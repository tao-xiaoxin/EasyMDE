import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PERSONAL_PATH_PATTERN =
  /(?:^|[\s"'`(=:,])(?:\/Users\/[A-Za-z0-9._-]+|\/home\/[A-Za-z0-9._-]+|[A-Za-z]:\\Users\\[A-Za-z0-9._-]+)/g;
const PRIVATE_KEY_PATTERN = /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g;
const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.mo',
  '.zip',
  '.gz',
  '.pdf'
]);

function listTrackedFiles() {
  return execFileSync('git', ['ls-files', '-z'], {
    cwd: repoRoot,
    encoding: 'utf8'
  })
    .split('\0')
    .filter(Boolean);
}

function isDisallowedArtifactPath(repoPath) {
  const normalized = repoPath.replaceAll('\\', '/');
  const segments = normalized.split('/');
  const basename = segments[segments.length - 1] || '';

  if (
    'vendor' === segments[0] ||
    'dist' === segments[0] ||
    segments.some((segment) =>
      [
        '.idea',
        '.cache',
        'coverage',
        'test-results',
        'playwright-report',
        'node_modules'
      ].includes(segment)
    )
  ) {
    return true;
  }

  if ('.DS_Store' === basename) {
    return true;
  }

  if (
    ('.env' === basename || basename.startsWith('.env.')) &&
    '.env.example' !== basename
  ) {
    return true;
  }

  if (/\.(?:log|bak|tmp)$/i.test(basename)) {
    return true;
  }

  return false;
}

function isScannedTextFile(repoPath) {
  const normalized = repoPath.replaceAll('\\', '/');
  const inScope =
    'easymde.php' === normalized ||
    'uninstall.php' === normalized ||
    ['src/', 'includes/', 'templates/', 'frontend/src/', 'scripts/', 'docs/'].some(
      (prefix) => normalized.startsWith(prefix)
    );

  if (!inScope) {
    return false;
  }

  if (
    normalized.startsWith('frontend/src/test/') ||
    /(?:\.(?:test|spec)|-test-harness|\.test-harness)\.[jt]sx?$/.test(normalized)
  ) {
    return false;
  }

  const extMatch = normalized.match(/\.[a-z0-9]+$/i);
  if (extMatch && BINARY_EXTENSIONS.has(extMatch[0].toLowerCase())) {
    return false;
  }

  return true;
}

function findPrivacyViolations(content, file) {
  const findings = [];

  for (const match of content.matchAll(PERSONAL_PATH_PATTERN)) {
    findings.push(`${file}: personal absolute path (${match[0].trim()})`);
  }

  for (const match of content.matchAll(PRIVATE_KEY_PATTERN)) {
    findings.push(`${file}: private key header (${match[0]})`);
  }

  return findings;
}

function findPngMetadataChunks(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return ['invalid PNG signature'];
  }

  const findings = [];
  let offset = 8;

  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;

    if (dataEnd + 4 > buffer.length) {
      findings.push(`truncated PNG chunk ${type}`);
      break;
    }

    if ('eXIf' === type || 'tIME' === type) {
      findings.push(`PNG ${type} metadata chunk`);
    } else if ('tEXt' === type || 'iTXt' === type || 'zTXt' === type) {
      const payload = buffer.subarray(dataStart, dataEnd);
      const nulIndex = payload.indexOf(0);
      const keyword = (
        -1 === nulIndex ? payload : payload.subarray(0, nulIndex)
      )
        .toString('latin1')
        .trim();
      findings.push(`PNG ${type} metadata chunk (${keyword || 'unnamed'})`);
    }

    offset = dataEnd + 4;
    if ('IEND' === type) {
      break;
    }
  }

  return findings;
}

function findJpegMetadataMarkers(buffer) {
  if (buffer.length < 4 || 0xff !== buffer[0] || 0xd8 !== buffer[1]) {
    return ['invalid JPEG SOI marker'];
  }

  const findings = [];
  let offset = 2;

  while (offset + 1 < buffer.length) {
    if (0xff !== buffer[offset]) {
      break;
    }
    while (offset < buffer.length && 0xff === buffer[offset]) {
      offset += 1;
    }
    if (offset >= buffer.length) {
      break;
    }

    const marker = buffer[offset];
    offset += 1;

    if (0xd9 === marker || 0xda === marker) {
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || 0x01 === marker) {
      continue;
    }
    if (offset + 2 > buffer.length) {
      findings.push(`truncated JPEG marker 0xFF${marker.toString(16)}`);
      break;
    }

    const segmentLength = buffer.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buffer.length) {
      findings.push(`invalid JPEG segment length at 0xFF${marker.toString(16)}`);
      break;
    }

    const payload = buffer.subarray(offset + 2, offset + segmentLength);
    if (0xe1 === marker) {
      const header = payload.subarray(0, 32).toString('latin1');
      if (header.startsWith('Exif')) {
        findings.push('JPEG APP1 EXIF metadata segment');
      } else if (header.includes('http://ns.adobe.com/xap/')) {
        findings.push('JPEG APP1 XMP metadata segment');
      } else {
        findings.push('JPEG APP1 metadata segment');
      }
    } else if (0xed === marker) {
      findings.push('JPEG APP13 Photoshop/IPTC metadata segment');
    } else if (0xfe === marker) {
      findings.push('JPEG COM comment segment');
    }

    offset += segmentLength;
  }

  return findings;
}

function buildPngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

test('tracked repository files contain no disallowed local or development artifacts', () => {
  const tracked = listTrackedFiles();
  assert.ok(tracked.length > 0, 'expected tracked files from git ls-files');

  const offenders = tracked.filter(isDisallowedArtifactPath);
  assert.deepEqual(offenders, []);

  // Verify the classifier catches disallowed artifacts and allows .env.example.
  const disallowedSamples = [
    '.env',
    '.env.local',
    'config/.env.production',
    '.DS_Store',
    'docs/.DS_Store',
    'debug.log',
    'src/Admin/AdminAssets.php.bak',
    'scratch.tmp',
    '.idea/workspace.xml',
    '.cache/output.json',
    'coverage/lcov.info',
    'test-results/junit.xml'
  ];
  for (const sample of disallowedSamples) {
    assert.equal(
      isDisallowedArtifactPath(sample),
      true,
      `expected disallowed artifact to be flagged: ${sample}`
    );
  }
  assert.equal(isDisallowedArtifactPath('.env.example'), false);
});

test('production source, scripts, and docs contain no hardcoded personal paths or private keys', () => {
  const files = listTrackedFiles().filter(isScannedTextFile);
  assert.ok(files.length > 0, 'expected production files to scan');

  const findings = [];
  for (const file of files) {
    const content = readFileSync(join(repoRoot, file), 'utf8');
    findings.push(...findPrivacyViolations(content, file));
  }

  assert.deepEqual(findings, []);

  // Verify detector catches personal paths and private key headers.
  assert.equal(
    findPrivacyViolations('const p = "/Users/alice/project";', 'a.ts').length,
    1
  );
  assert.equal(
    findPrivacyViolations('path: /home/bob/site', 'b.md').length,
    1
  );
  assert.equal(
    findPrivacyViolations('dir = "C:\\Users\\carol\\repo"', 'c.php').length,
    1
  );
  assert.equal(
    findPrivacyViolations('-----BEGIN RSA PRIVATE KEY-----', 'd.txt').length,
    1
  );
  assert.equal(
    findPrivacyViolations('-----BEGIN PRIVATE KEY-----', 'e.txt').length,
    1
  );
});

test('tracked PNG and JPEG images under assets/images/ and docs/assets/ contain no EXIF, XMP, IPTC, or creator metadata', () => {
  const images = listTrackedFiles().filter(
    (file) =>
      (file.startsWith('assets/images/') || file.startsWith('docs/assets/')) &&
      /\.(?:png|jpe?g)$/i.test(file)
  );
  assert.ok(images.length > 0, 'expected tracked PNG/JPEG images to inspect');

  const violations = [];
  for (const file of images) {
    const buffer = readFileSync(join(repoRoot, file));
    const findings = file.toLowerCase().endsWith('.png')
      ? findPngMetadataChunks(buffer)
      : findJpegMetadataMarkers(buffer);
    for (const finding of findings) {
      violations.push(`${file}: ${finding}`);
    }
  }

  assert.deepEqual(violations, []);

  // Verify binary PNG and JPEG metadata detectors catch synthetic metadata payloads.
  const cleanPng = Buffer.concat([
    PNG_SIGNATURE,
    buildPngChunk('IHDR', Buffer.alloc(13)),
    buildPngChunk('IEND', Buffer.alloc(0))
  ]);
  assert.deepEqual(findPngMetadataChunks(cleanPng), []);

  const dirtyPng = Buffer.concat([
    PNG_SIGNATURE,
    buildPngChunk('IHDR', Buffer.alloc(13)),
    buildPngChunk('eXIf', Buffer.from('MM\x00\x2a')),
    buildPngChunk('iTXt', Buffer.from('XML:com.adobe.xmp\x00\x00\x00\x00\x00<xmp/>')),
    buildPngChunk('tEXt', Buffer.from('Software\x00Photoshop')),
    buildPngChunk('IEND', Buffer.alloc(0))
  ]);
  assert.deepEqual(findPngMetadataChunks(dirtyPng), [
    'PNG eXIf metadata chunk',
    'PNG iTXt metadata chunk (XML:com.adobe.xmp)',
    'PNG tEXt metadata chunk (Software)'
  ]);

  const cleanJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xd9]);
  assert.deepEqual(findJpegMetadataMarkers(cleanJpeg), []);

  const exifPayload = Buffer.from('Exif\x00\x00MM');
  const xmpPayload = Buffer.from('http://ns.adobe.com/xap/1.0/\x00<xmp/>');
  const iptcPayload = Buffer.from('Photoshop 3.0\x00');
  const jpegSegment = (marker, payload) => {
    const header = Buffer.alloc(4);
    header[0] = 0xff;
    header[1] = marker;
    header.writeUInt16BE(payload.length + 2, 2);
    return Buffer.concat([header, payload]);
  };
  const dirtyJpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    jpegSegment(0xe1, exifPayload),
    jpegSegment(0xe1, xmpPayload),
    jpegSegment(0xed, iptcPayload),
    Buffer.from([0xff, 0xd9])
  ]);
  assert.deepEqual(findJpegMetadataMarkers(dirtyJpeg), [
    'JPEG APP1 EXIF metadata segment',
    'JPEG APP1 XMP metadata segment',
    'JPEG APP13 Photoshop/IPTC metadata segment'
  ]);
});
