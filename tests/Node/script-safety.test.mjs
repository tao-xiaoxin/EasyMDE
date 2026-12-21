import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

const repoRoot = new URL('../..', import.meta.url).pathname;
const syntheticAdminUser = `easymde-script-test-${process.pid}`;
const syntheticAdminPassword = randomUUID();

function makeTempRoot(prefix) {
  return mkdtempSync(join('/tmp', prefix));
}

function writeFile(path, content = '') {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function makeFakeBin(root, commands) {
  const bin = join(root, 'bin');
  mkdirSync(bin, { recursive: true });

  for (const command of commands) {
    const target = join(bin, command);
    writeFile(
      target,
      [
        '#!/usr/bin/env bash',
        `echo "${command} $*" >> "${join(root, 'command.log')}"`,
        'exit 1'
      ].join('\n')
    );
    chmodSync(target, 0o755);
  }

  return bin;
}

function makeInstallerFixture(t, tag) {
  const root = makeTempRoot('easymde-test-installer-');
  const core = makeTempRoot('easymde-core-');
  const tests = makeTempRoot('easymde-tests-lib-');
  t.after(() => {
    for (const dir of [root, core, tests]) rmSync(dir, { recursive: true, force: true });
  });

  const source = `wordpress-develop-${tag}`;
  const phpunit = join(root, source, 'tests/phpunit');
  writeFile(join(root, 'wordpress/wp-settings.php'), 'core');
  writeFile(join(phpunit, 'includes/bootstrap.php'), 'bootstrap');
  writeFile(join(phpunit, 'data/images/test.jpg'), 'image');
  writeFile(join(phpunit, 'tests/unrelated.php'));
  writeFile(join(root, source, 'wp-tests-config-sample.php'), [
    '<?php',
    "define( 'ABSPATH', dirname( __FILE__ ) . '/src/' );",
    "define( 'DB_NAME', 'youremptytestdbnamehere' );",
    "define( 'DB_USER', 'yourusernamehere' );",
    "define( 'DB_PASSWORD', 'yourpasswordhere' );",
    "define( 'DB_HOST', 'localhost' );"
  ].join('\n'));

  const bin = join(root, 'bin');
  const log = join(root, 'command.log');
  writeFile(join(bin, 'curl'), [
    '#!/usr/bin/env bash',
    'set -e',
    'url="${@: -1}"',
    `echo "$url" >> "${log}"`,
    'case "$url" in',
    `  https://wordpress.org/*) tar -czf - -C "${root}" wordpress ;;`,
    `  https://codeload.github.com/*) tar -czf - -C "${root}" "${source}"; exit "\${TEST_DOWNLOAD_STATUS:-0}" ;;`,
    '  *) exit 1 ;;',
    'esac'
  ].join('\n'));
  writeFile(join(bin, 'mysql'), `#!/usr/bin/env bash\necho mysql >> "${log}"\n`);
  chmodSync(join(bin, 'curl'), 0o755);
  chmodSync(join(bin, 'mysql'), 0o755);

  const env = { PATH: `${bin}:${process.env.PATH}`, WP_CORE_DIR: core, WP_TESTS_DIR: tests };
  return { core, tests, phpunit, log, env };
}

function runScript(script, args, options = {}) {
  return spawnSync('bash', [join(repoRoot, script), ...args], {
    cwd: options.cwd || repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      WORDPRESS_ADMIN_USER: syntheticAdminUser,
      WORDPRESS_ADMIN_PASSWORD: syntheticAdminPassword,
      ...options.env
    }
  });
}

test('release setup rejects unsafe WP paths before cleanup or wp calls', () => {
  const root = makeTempRoot('easymde-release-safety-');
  const releaseZip = join(root, 'easymde.zip');
  const sentinel = join(root, 'sentinel.txt');
  const fakeBin = makeFakeBin(root, ['wp']);

  try {
    writeFile(releaseZip, 'zip fixture');
    writeFile(sentinel, 'keep me');

    const result = runScript('scripts/setup-wordpress-release.sh', [releaseZip], {
      cwd: root,
      env: {
        PATH: `${fakeBin}:${process.env.PATH}`,
        EASYMDE_DB_NAME: 'easymde_release',
        EASYMDE_WP_PATH: '.'
      }
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing unsafe EASYMDE_WP_PATH/);
    assert.equal(existsSync(sentinel), true);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release setup rejects arbitrary absolute easymde paths before cleanup or wp calls', () => {
  const root = makeTempRoot('easymde-release-safety-');
  const releaseZip = join(root, 'easymde.zip');
  const unsafePath = join(repoRoot, 'easymde-review-risk');
  const sentinel = join(unsafePath, 'sentinel.txt');
  const fakeBin = makeFakeBin(root, ['wp']);

  try {
    writeFile(releaseZip, 'zip fixture');
    writeFile(sentinel, 'keep me');

    const result = runScript('scripts/setup-wordpress-release.sh', [releaseZip], {
      env: {
        PATH: `${fakeBin}:${process.env.PATH}`,
        EASYMDE_DB_NAME: 'easymde_release',
        EASYMDE_WP_PATH: unsafePath
      }
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing unsafe EASYMDE_WP_PATH/);
    assert.equal(existsSync(sentinel), true);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(unsafePath, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test('release setup rejects symlink escapes before cleanup or wp calls', () => {
  const root = makeTempRoot('easymde-release-safety-');
  const releaseZip = join(root, 'easymde.zip');
  const unsafeTarget = join(repoRoot, 'easymde-symlink-target');
  const unsafeLink = join('/tmp', `easymde-symlink-link-${process.pid}-${Date.now()}`);
  const sentinel = join(unsafeTarget, 'sentinel.txt');
  const fakeBin = makeFakeBin(root, ['wp']);

  try {
    writeFile(releaseZip, 'zip fixture');
    writeFile(sentinel, 'keep me');
    symlinkSync(unsafeTarget, unsafeLink, 'dir');

    const result = runScript('scripts/setup-wordpress-release.sh', [releaseZip], {
      env: {
        PATH: `${fakeBin}:${process.env.PATH}`,
        EASYMDE_DB_NAME: 'easymde_release',
        EASYMDE_WP_PATH: unsafeLink
      }
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing unsafe EASYMDE_WP_PATH/);
    assert.equal(existsSync(sentinel), true);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(unsafeLink, { force: true });
    rmSync(unsafeTarget, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test('release setup rejects symlinked temp easymde paths before cleanup or wp calls', () => {
  const root = makeTempRoot('easymde-release-safety-');
  const releaseZip = join(root, 'easymde.zip');
  const unsafeTarget = join('/tmp', `easymde-symlink-target-${process.pid}-${Date.now()}`);
  const unsafeLink = join('/tmp', `easymde-symlink-link-${process.pid}-${Date.now()}`);
  const sentinel = join(unsafeTarget, 'sentinel.txt');
  const fakeBin = makeFakeBin(root, ['wp']);

  try {
    writeFile(releaseZip, 'zip fixture');
    writeFile(sentinel, 'keep me');
    symlinkSync(unsafeTarget, unsafeLink, 'dir');

    const result = runScript('scripts/setup-wordpress-release.sh', [releaseZip], {
      env: {
        PATH: `${fakeBin}:${process.env.PATH}`,
        EASYMDE_DB_NAME: 'easymde_release',
        EASYMDE_WP_PATH: unsafeLink
      }
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Symlinked destructive paths/);
    assert.equal(existsSync(sentinel), true);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(unsafeLink, { force: true });
    rmSync(unsafeTarget, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test('release setup rejects non-EasyMDE database names before wp config or reset', () => {
  const root = makeTempRoot('easymde-release-safety-');
  const releaseZip = join(root, 'easymde.zip');
  const wpPath = join(root, 'easymde-safe-wp');
  const fakeBin = makeFakeBin(root, ['wp']);

  try {
    writeFile(releaseZip, 'zip fixture');

    const result = runScript('scripts/setup-wordpress-release.sh', [releaseZip], {
      env: {
        PATH: `${fakeBin}:${process.env.PATH}`,
        EASYMDE_DB_NAME: 'wordpress',
        EASYMDE_WP_PATH: wpPath
      }
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing to reset non-EasyMDE database/);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release setup rejects non-test EasyMDE database names before wp config or reset', () => {
  const root = makeTempRoot('easymde-release-safety-');
  const releaseZip = join(root, 'easymde.zip');
  const wpPath = join(root, 'easymde-safe-wp');
  const fakeBin = makeFakeBin(root, ['wp']);

  try {
    writeFile(releaseZip, 'zip fixture');

    const result = runScript('scripts/setup-wordpress-release.sh', [releaseZip], {
      env: {
        PATH: `${fakeBin}:${process.env.PATH}`,
        EASYMDE_DB_NAME: 'easymde_production',
        EASYMDE_WP_PATH: wpPath
      }
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing to reset non-EasyMDE database/);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release setup keeps the WP_CLI_PHP_ARGS shellcheck directive parseable', () => {
  const source = readFileSync(join(repoRoot, 'scripts/setup-wordpress-release.sh'), 'utf8');

  assert.match(source, /WP_CLI_PHP_ARGS is a local CI override string for PHP flags\.\n\t# shellcheck disable=SC2086\n\tphp \$\{WP_CLI_PHP_ARGS\}/);
  assert.doesNotMatch(source, /shellcheck disable=SC2086 --/);
});

test('destructive script safety logic is shared instead of copied into setup scripts', () => {
  const helper = readFileSync(join(repoRoot, 'scripts/lib/easymde-script-safety.sh'), 'utf8');
  const releaseSetup = readFileSync(join(repoRoot, 'scripts/setup-wordpress-release.sh'), 'utf8');
  const testInstaller = readFileSync(join(repoRoot, 'scripts/install-wp-tests.sh'), 'utf8');

  assert.match(helper, /easymde_validate_destructive_path\(\)/);
  assert.match(helper, /easymde_prepare_destructive_path\(\)/);
  assert.match(releaseSetup, /source "\$\{SCRIPT_DIR\}\/lib\/easymde-script-safety\.sh"/);
  assert.match(testInstaller, /source "\$\{SCRIPT_DIR\}\/lib\/easymde-script-safety\.sh"/);
  assert.doesNotMatch(releaseSetup, /case "\$\{path\}" in/);
  assert.doesNotMatch(testInstaller, /case "\$\{path\}" in/);
});

test('WordPress test installer rejects unsafe core and tests paths before downloads', () => {
  const root = makeTempRoot('easymde-test-installer-');
  const sentinel = join(root, 'sentinel.txt');
  const fakeBin = makeFakeBin(root, ['curl', 'tar', 'mysql']);

  try {
    writeFile(sentinel, 'keep me');

    const result = runScript(
      'scripts/install-wp-tests.sh',
      ['easymde_phpunit', 'root', 'root', '127.0.0.1', '6.7'],
      {
        cwd: root,
        env: {
          PATH: `${fakeBin}:${process.env.PATH}`,
          WP_CORE_DIR: '.',
          WP_TESTS_DIR: root
        }
      }
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing unsafe WP_CORE_DIR/);
    assert.equal(existsSync(sentinel), true);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('WordPress test installer rejects arbitrary absolute easymde paths before downloads', () => {
  const root = makeTempRoot('easymde-test-installer-');
  const unsafeCoreDir = join(repoRoot, 'easymde-review-core');
  const sentinel = join(unsafeCoreDir, 'sentinel.txt');
  const fakeBin = makeFakeBin(root, ['curl', 'tar', 'mysql']);

  try {
    writeFile(sentinel, 'keep me');

    const result = runScript(
      'scripts/install-wp-tests.sh',
      ['easymde_phpunit', 'root', 'root', '127.0.0.1', '6.7'],
      {
        env: {
          PATH: `${fakeBin}:${process.env.PATH}`,
          WP_CORE_DIR: unsafeCoreDir,
          WP_TESTS_DIR: root
        }
      }
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing unsafe WP_CORE_DIR/);
    assert.equal(existsSync(sentinel), true);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(unsafeCoreDir, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test('WordPress test installer rejects crafted database names before mysql', () => {
  const root = makeTempRoot('easymde-test-installer-');
  const fakeBin = makeFakeBin(root, ['curl', 'tar', 'mysql']);
  const unsafeName = 'easymde_bad`; DROP DATABASE wordpress; --';

  try {
    const result = runScript(
      'scripts/install-wp-tests.sh',
      [unsafeName, 'root', 'root', '127.0.0.1', '6.7'],
      {
        env: {
          PATH: `${fakeBin}:${process.env.PATH}`,
          WP_CORE_DIR: join(root, 'easymde-core'),
          WP_TESTS_DIR: join(root, 'easymde-tests-lib')
        }
      }
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing unsafe test database/);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('WordPress test installer rejects non-test EasyMDE database names before mysql', () => {
  const root = makeTempRoot('easymde-test-installer-');
  const fakeBin = makeFakeBin(root, ['curl', 'tar', 'mysql']);

  try {
    const result = runScript(
      'scripts/install-wp-tests.sh',
      ['easymde_production', 'root', 'root', '127.0.0.1', '6.7'],
      {
        env: {
          PATH: `${fakeBin}:${process.env.PATH}`,
          WP_CORE_DIR: join(root, 'easymde-core'),
          WP_TESTS_DIR: join(root, 'easymde-tests-lib')
        }
      }
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing unsafe test database/);
    assert.equal(existsSync(join(root, 'command.log')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

for (const [version, tag] of [['6.7', '6.7.0'], ['6.7.2', '6.7.2']]) {
  test(`WordPress test installer installs ${version} from one develop archive and escapes config values`, (t) => {
    const { core, tests, log, env } = makeInstallerFixture(t, tag);
    const dbUser = 'user/with&slash\\name';
    const dbPass = 'pa/ss&\\word';
    const dbHost = '127.0.0.1:3306';
    const result = runScript('scripts/install-wp-tests.sh', ['easymde_phpunit', dbUser, dbPass, dbHost, version], { env });

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), [
      `https://wordpress.org/wordpress-${version}.tar.gz`,
      `https://codeload.github.com/WordPress/wordpress-develop/tar.gz/refs/tags/${tag}`,
      'mysql'
    ]);
    assert.equal(readFileSync(join(core, 'wp-settings.php'), 'utf8'), 'core');
    assert.deepEqual(readdirSync(tests).sort(), ['data', 'includes', 'wp-tests-config.php']);
    assert.equal(readFileSync(join(tests, 'includes/bootstrap.php'), 'utf8'), 'bootstrap');
    assert.equal(readFileSync(join(tests, 'data/images/test.jpg'), 'utf8'), 'image');
    const config = readFileSync(join(tests, 'wp-tests-config.php'), 'utf8');
    assert.ok(config.includes(core), config);
    assert.ok(config.includes(dbUser), config);
    assert.ok(config.includes(dbPass), config);
    assert.ok(config.includes(dbHost), config);
  });
}

for (const failure of ['download', 'extraction']) {
  test(`WordPress test installer stops before mysql on develop archive ${failure} failure`, (t) => {
    const { phpunit, log, env } = makeInstallerFixture(t, '6.7.0');
    if (failure === 'download') env.TEST_DOWNLOAD_STATUS = '22';
    else rmSync(join(phpunit, 'data'), { recursive: true });

    const result = runScript('scripts/install-wp-tests.sh', ['easymde_phpunit', 'root', 'root', '127.0.0.1', '6.7'], { env });
    assert.notEqual(result.status, 0);
    const commands = readFileSync(log, 'utf8');
    assert.match(commands, /wordpress-develop/);
    assert.doesNotMatch(commands, /mysql/);
  });
}
