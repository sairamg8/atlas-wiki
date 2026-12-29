import { readFileSync } from 'node:fs';

import type { Package } from '@affine-tools/utils/workspace';

import { PackageToDistribution } from './distribution';
import { ProjectRoot } from './path';

export interface BuildFlags {
  channel: 'stable' | 'beta' | 'internal' | 'canary';
  mode: 'development' | 'production';
}

export function getBuildConfig(
  pkg: Package,
  buildFlags: BuildFlags
): BUILD_CONFIG_TYPE {
  const distribution = PackageToDistribution.get(pkg.name);

  if (!distribution) {
    throw new Error(`Distribution for ${pkg.name} is not found`);
  }

  // Atlas: the packages keep AFFiNE's version. The one of the app and the AFFiNE
  // it really has are in package.json; tools/atlas/version.mjs writes both.
  const { version, affineVersion } = JSON.parse(
    readFileSync(ProjectRoot.join('package.json').value, 'utf8')
  );

  const buildPreset: Record<BuildFlags['channel'], BUILD_CONFIG_TYPE> = {
    get stable() {
      return {
        debug: buildFlags.mode === 'development',
        distribution,
        // Atlas: Android runs the desktop UI (apps/android/src/app.tsx).
        isDesktopEdition: (
          [
            'web',
            'desktop',
            'admin',
            'android',
          ] as BUILD_CONFIG_TYPE['distribution'][]
        ).includes(distribution),
        isMobileEdition: (
          ['mobile', 'ios'] as BUILD_CONFIG_TYPE['distribution'][]
        ).includes(distribution),
        isElectron: distribution === 'desktop',
        isWeb: distribution === 'web',
        isMobileWeb: distribution === 'mobile',
        isIOS: distribution === 'ios',
        isAndroid: distribution === 'android',
        isNative:
          distribution === 'desktop' ||
          distribution === 'ios' ||
          distribution === 'android',
        isAdmin: distribution === 'admin',

        appBuildType: 'stable' as const,
        appVersion: version,
        // editorVersion: pkg.dependencies['@blocksuite/affine'],
        editorVersion: affineVersion,
        githubUrl: 'https://github.com/sairamg8/tessera-atlas-releases',
        changelogUrl:
          'https://github.com/sairamg8/tessera-atlas-releases/releases',
        downloadUrl:
          'https://github.com/sairamg8/tessera-atlas-releases/releases/latest',
        pricingUrl: 'https://affine.pro/pricing',
        // Atlas has no Discord server: questions go to the issues of the release repo
        discordUrl: 'https://github.com/sairamg8/tessera-atlas-releases/issues',
        requestLicenseUrl: 'https://affine.pro/redirect/license',
        imageProxyUrl: '/api/worker/image-proxy',
        linkPreviewUrl: '/api/worker/link-preview',
        SENTRY_DSN: process.env.SENTRY_DSN ?? '',
      };
    },
    get beta() {
      return {
        ...this.stable,
        appBuildType: 'beta' as const,
      };
    },
    get internal() {
      return {
        ...this.stable,
        appBuildType: 'internal' as const,
      };
    },
    // canary will be aggressive and enable all features
    get canary() {
      return {
        ...this.stable,
        appBuildType: 'canary' as const,
      };
    },
  };

  const currentBuild = buildFlags.channel;

  if (!(currentBuild in buildPreset)) {
    throw new Error(`BUILD_TYPE ${currentBuild} is not supported`);
  }

  const currentBuildPreset = buildPreset[currentBuild];

  const environmentPreset = {
    changelogUrl: process.env.CHANGELOG_URL ?? currentBuildPreset.changelogUrl,
  };

  return {
    ...currentBuildPreset,
    // environment preset will overwrite current build preset
    // this environment variable is for debug proposes only
    // do not put them into CI
    ...(process.env.CI ? {} : environmentPreset),
  };
}
