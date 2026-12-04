const ZERO_AREA_TRANSFORM_EPSILON = 1e-9;

const STRICT_CSS_NUMBER_TOKEN = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/u;

const PLANAR_TRANSFORM_FUNCTIONS = new Set([
  'matrix',
  'translate',
  'translatex',
  'translatey',
  'translatez',
  'translate3d',
  'scale',
  'scalex',
  'scaley',
  'scalez',
  'scale3d',
  'rotate',
  'rotatez',
  'skew',
  'skewx',
  'skewy'
]);

function strictTransformNumber(token: string): number | null {
  const trimmed = token.trim();
  if (!STRICT_CSS_NUMBER_TOKEN.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function strictRotateAngle(token: string): number | null {
  const unit = /(?:deg|grad|rad|turn)$/u.exec(token);
  return unit ? strictTransformNumber(token.slice(0, unit.index)) : null;
}

function independentRotateIsPlanar(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (!normalized || 'none' === normalized) return true;

  const tokens = normalized.split(/[ \t\n\f\r]+/u);
  // CSS allows the angle before or after the axis.
  const leadingAngle = strictRotateAngle(tokens[0] ?? '');
  const angle = leadingAngle ?? strictRotateAngle(tokens[tokens.length - 1] ?? '');
  if (null === angle) return false;
  const axis = null === leadingAngle ? tokens.slice(0, -1) : tokens.slice(1);
  if (0 === axis.length) return true;
  const [axisName] = axis;
  if (1 === axis.length) {
    return 'z' === axisName || (0 === angle && ('x' === axisName || 'y' === axisName));
  }
  if (3 !== axis.length) return false;
  const [x, y, z] = axis.map(strictTransformNumber);
  if (null === x || null === y || null === z) return false;
  return 0 === angle || (0 === x && 0 === y);
}

function strictScaleFactor(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith('%')) {
    const numeric = strictTransformNumber(trimmed.slice(0, -1));
    return null === numeric ? null : numeric / 100;
  }
  return strictTransformNumber(trimmed);
}

function parseTransformFunctionList(value: string): Array<Readonly<{ args: string; name: string }>> | null {
  const functions: Array<Readonly<{ args: string; name: string }>> = [];
  let index = 0;
  const length = value.length;
  while (index < length) {
    while (index < length && /\s/u.test(value[index] ?? '')) index += 1;
    if (index >= length) break;
    const nameStart = index;
    while (index < length && /[a-z0-9-]/u.test(value[index] ?? '')) index += 1;
    const name = value.slice(nameStart, index);
    if (!name || '(' !== value[index]) return null;
    index += 1;
    const argsStart = index;
    let depth = 1;
    while (index < length && depth > 0) {
      const ch = value[index];
      if ('(' === ch) depth += 1;
      else if (')' === ch) depth -= 1;
      index += 1;
    }
    if (0 !== depth) return null;
    const args = value.slice(argsStart, index - 1).trim();
    if (!args) return null;
    functions.push({ args, name });
  }
  return functions.length > 0 ? functions : null;
}

function matrix3dCollapsesPlanarArea(args: string, hasFlatProjection?: () => boolean): boolean {
  const parsed = args.split(',').map(strictTransformNumber);
  if (16 !== parsed.length) return false;
  const matrix: number[] = [];
  for (const entry of parsed) {
    if (null === entry) return false;
    matrix.push(entry);
  }
  const [m11, m12, m13, m14, m21, m22, m23, m24, , , , , , , , m44] = matrix;
  if (
    undefined === m11 ||
    undefined === m12 ||
    undefined === m13 ||
    undefined === m14 ||
    undefined === m21 ||
    undefined === m22 ||
    undefined === m23 ||
    undefined === m24 ||
    undefined === m44
  ) {
    return false;
  }
  if (
    Math.hypot(m11, m12, m13, m14) <= ZERO_AREA_TRANSFORM_EPSILON ||
    Math.hypot(m21, m22, m23, m24) <= ZERO_AREA_TRANSFORM_EPSILON
  ) {
    return true;
  }
  if (
    Math.abs(m14) <= ZERO_AREA_TRANSFORM_EPSILON &&
    Math.abs(m24) <= ZERO_AREA_TRANSFORM_EPSILON &&
    Math.abs(m44) > ZERO_AREA_TRANSFORM_EPSILON
  ) {
    // A projection onto XY can look singular before other 3D transforms apply.
    const crossX = m12 * m23 - m13 * m22;
    const crossY = m13 * m21 - m11 * m23;
    const crossZ = m11 * m22 - m12 * m21;
    const scale = m44 * m44;
    return Math.hypot(crossX, crossY, crossZ) / scale <= ZERO_AREA_TRANSFORM_EPSILON ||
      (Math.abs(crossZ) / scale <= ZERO_AREA_TRANSFORM_EPSILON && hasFlatProjection?.() === true);
  }
  return false;
}

/**
 * Reports whether a computed CSS `transform` collapses a 2D box's painted area
 * to zero (singular 2D matrix, dependent 3D basis vectors, or an explicit
 * zero-scale function in a planar CSSOM/JSDOM transform list).
 */
export function pseudoTransformCollapsesArea(transformValue: string, hasFlatProjection?: () => boolean): boolean {
  const normalized = transformValue.trim().toLowerCase();
  if (!normalized || 'none' === normalized) return false;
  const functions = parseTransformFunctionList(normalized);
  if (!functions) return false;
  const soleFunction = 1 === functions.length ? functions[0] : undefined;
  if (soleFunction && 'matrix3d' === soleFunction.name) {
    return matrix3dCollapsesPlanarArea(soleFunction.args, hasFlatProjection);
  }
  let collapsesArea = false;
  for (const fn of functions) {
    if (!PLANAR_TRANSFORM_FUNCTIONS.has(fn.name)) return false;
    if ('matrix' === fn.name) {
      const parsed = fn.args.split(',').map(strictTransformNumber);
      if (6 !== parsed.length || parsed.some((entry) => null === entry)) return false;
      const [a, b, c, d] = parsed;
      if (
        null === a ||
        null === b ||
        null === c ||
        null === d ||
        undefined === a ||
        undefined === b ||
        undefined === c ||
        undefined === d
      ) {
        return false;
      }
      if (Math.abs(a * d - b * c) <= ZERO_AREA_TRANSFORM_EPSILON) {
        collapsesArea = true;
      }
    } else if ('scale' === fn.name) {
      const parsed = fn.args.split(',').map(strictScaleFactor);
      if ((1 !== parsed.length && 2 !== parsed.length) || parsed.some((entry) => null === entry)) {
        return false;
      }
      const sx = parsed[0];
      const sy = 2 === parsed.length ? parsed[1] : sx;
      if (null === sx || undefined === sx || null === sy || undefined === sy) return false;
      if (Math.abs(sx) <= ZERO_AREA_TRANSFORM_EPSILON || Math.abs(sy) <= ZERO_AREA_TRANSFORM_EPSILON) {
        collapsesArea = true;
      }
    } else if ('scalex' === fn.name || 'scaley' === fn.name) {
      if (fn.args.includes(',')) return false;
      const factor = strictScaleFactor(fn.args);
      if (null === factor) return false;
      if (Math.abs(factor) <= ZERO_AREA_TRANSFORM_EPSILON) {
        collapsesArea = true;
      }
    } else if ('scale3d' === fn.name) {
      const parsed = fn.args.split(',').map(strictScaleFactor);
      if (3 !== parsed.length || parsed.some((entry) => null === entry)) return false;
      const sx = parsed[0];
      const sy = parsed[1];
      if (null === sx || undefined === sx || null === sy || undefined === sy) return false;
      if (Math.abs(sx) <= ZERO_AREA_TRANSFORM_EPSILON || Math.abs(sy) <= ZERO_AREA_TRANSFORM_EPSILON) {
        collapsesArea = true;
      }
    } else if ('scalez' === fn.name) {
      if (fn.args.includes(',')) return false;
      if (null === strictScaleFactor(fn.args)) return false;
    }
  }
  return collapsesArea;
}

/**
 * Out-of-flow (`position: absolute` or `fixed`) empty/whitespace-only pseudos
 * whose transform collapses their painted area to zero occupy zero layout
 * space and would become phantom normal-flow blocks when WeChat strips
 * positioning at Save+Refresh.
 */
export function isZeroAreaOutOfFlowEmptyPseudo(
  computed: CSSStyleDeclaration,
  textContent: string,
  hasSvgContent = false
): boolean {
  if (hasSvgContent || '' !== textContent.trim()) return false;
  const position = computed.getPropertyValue('position').trim().toLowerCase();
  if ('absolute' !== position && 'fixed' !== position) return false;
  return pseudoTransformCollapsesArea(computed.getPropertyValue('transform'), () => {
    // The pasted host is flat because its transform-style and perspective are not exported.
    return independentRotateIsPlanar(computed.getPropertyValue('rotate'));
  });
}
