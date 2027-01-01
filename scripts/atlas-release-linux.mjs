import fs from 'node:fs';
import path from 'node:path';

import { downloadRpm } from '../tools/atlas/public-release.mjs';
import { findOne, q } from './atlas-release-setup.mjs';

export async function checkLinuxTools(run) {
  await run(
    'host',
    'check-screen',
    'command -v xvfb-run || { echo "The app is started on a hidden screen. Install xvfb-run first (Fedora: sudo dnf install xorg-x11-server-Xvfb)."; exit 1; }'
  );
  await run(
    'host',
    'check-squashfs',
    'command -v mksquashfs || { echo "The AppImage is made with mksquashfs. Install it first (Fedora: sudo dnf install squashfs-tools)."; exit 1; }'
  );
}

export async function linuxPackages({
  root,
  node,
  version,
  make,
  before,
  logs,
  run,
}) {
  // rpm: the patched spec copies from %{_topdir}/BUILD, which rpm 4.20 only uses with this macro.
  const rpmHome = path.join(root, 'node_modules/.cache/atlas-rpmhome');
  fs.mkdirSync(rpmHome, { recursive: true });
  fs.writeFileSync(
    path.join(rpmHome, '.rpmmacros'),
    '%_builddir %{_topdir}/BUILD\n%_build_id_links none\n'
  );
  await run(
    'host',
    'desktop-rpm',
    `${node} && BUILD_TYPE=stable SKIP_WEB_BUILD=1 SKIP_GENERATE_ASSETS=1 HOME=${q(rpmHome)} yarn affine @affine/electron make --skip-package --platform linux --arch x64 --targets @electron-forge/maker-rpm`
  );
  await run(
    'box',
    'desktop-deb',
    `${node} && BUILD_TYPE=stable SKIP_WEB_BUILD=1 SKIP_GENERATE_ASSETS=1 yarn affine @affine/electron make --skip-package --platform linux --arch x64 --targets @electron-forge/maker-deb`
  );
  const rpm = findOne(path.join(make, 'rpm'), '.rpm');
  const deb = findOne(path.join(make, 'deb'), '.deb');
  if (!rpm || !deb) throw new Error('Missing Linux package');
  await run(
    'host',
    'verify-rpm',
    `test "$(rpm -qp --qf '%{NAME} %{VERSION} %{ARCH}' ${q(rpm)})" = 'atlas-wiki ${version} x86_64' &&
     files=$(rpm -qpl ${q(rpm)}) &&
     ! grep -q '^/usr/lib/[.]build-id/' <<< "$files"`
  );
  await run(
    'box',
    'verify-deb',
    `test "$(dpkg-deb --show --showformat='\${Package} \${Version} \${Architecture}' ${q(deb)})" = 'atlas-wiki ${version} amd64'`
  );
  const portable = `Atlas-Wiki-${version}-linux-x64`;
  await run(
    'host',
    'desktop-portable',
    `bash tools/atlas/linux-packages.sh ${q(path.join(make, '../AtlasWiki-linux-x64'))} ${version} ${q(make)}`
  );
  // The real app, with the data of the version that people have now.
  const earlier = before ? [downloadRpm(before, logs)] : [];
  await run(
    'host',
    'app-check',
    `${node} && xvfb-run -a -s '-screen 0 1400x900x24' node tools/atlas/app-check/run.mjs ${[...earlier, rpm].map(q).join(' ')}`
  );
  return [
    [rpm, `Atlas-Wiki-${version}-1.x86_64.rpm`],
    [deb, `Atlas-Wiki_${version}_amd64.deb`],
    [path.join(make, `${portable}.AppImage`), `${portable}.AppImage`],
    [path.join(make, `${portable}.tar.gz`), `${portable}.tar.gz`],
  ];
}
