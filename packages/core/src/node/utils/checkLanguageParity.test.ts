import type { UserConfig } from '@rspress/shared';
import { logger } from '@rspress/shared/logger';
import { beforeEach, describe, expect, it, rs } from '@rstest/core';
import { fs, vol } from 'memfs';
import { checkLanguageParity } from './checkLanguageParity';

rs.mock('node:fs/promises', () => {
  return { default: fs.promises };
});
rs.mock('@rspress/shared/logger', () => ({
  logger: {
    info: rs.fn(),
    warn: rs.fn(),
    error: rs.fn(),
    success: rs.fn(),
  },
}));

describe('checkLanguageParity', () => {
  beforeEach(() => {
    vol.reset();
    rs.clearAllMocks();
  });

  // base config
  const mockConfig = {
    root: '/content',
    locales: [
      { lang: 'en', label: 'en' },
      { lang: 'zh', label: 'zh' },
    ],
    languageParity: {
      enabled: true,
      include: [],
      exclude: [],
    },
  } as UserConfig;

  it('checks all directories when include is empty', async () => {
    vol.fromJSON({
      '/content/en/docs/guide.mdx': 'English content',
      '/content/zh/docs/guide.mdx': '中文内容',
      '/content/en/api/api.mdx': 'API docs',
      // '/content/zh/api/api.mdx': 'API 文档',
    });

    await expect(checkLanguageParity(mockConfig)).rejects.toThrow(
      'zh/api/api.mdx',
    );
  });

  it('only check docs and about/me directory', async () => {
    vol.fromJSON({
      '/content/en/docs/guide.md': 'English content',
      '/content/zh/docs/guide.md': '中文内容',
      '/content/en/api/api.md': 'API docs',
      // '/content/zh/api/api.md': 'API 文档',
      '/content/en/about/me/secret.mdx': 'secret',
      '/content/zh/about/me/secret.mdx': '秘密',
      '/content/en/about/qq/secret.mdx': 'secret',
      // '/content/zh/about/qq/secret.mdx': '秘密',
    });
    const onlyIncludeConfig: UserConfig = {
      ...mockConfig,
      languageParity: {
        include: ['docs', 'about/me'],
      },
    };

    await checkLanguageParity(onlyIncludeConfig);
    expect(logger.success).toHaveBeenCalledWith(
      'Language parity checked successfully.',
    );
  });

  it('excludes configured paths and files', async () => {
    vol.fromJSON({
      '/content/en/docs/guide.mdx': 'English content',
      '/content/zh/docs/guide.mdx': '中文内容',
      '/content/en/api/api.mdx': 'API docs',
      // '/content/zh/api/api.mdx': 'API 文档',
      '/content/en/excludePath/secret.md': 'Secret English content',
      //content/zh/excludePath/secret.md，
    });
    const excludeConfig = {
      ...mockConfig,
      languageParity: {
        exclude: ['excludePath', 'api/api.mdx'],
      },
    };

    await checkLanguageParity(excludeConfig);
    expect(logger.success).toHaveBeenCalledWith(
      'Language parity checked successfully.',
    );
  });

  it('does not exclude paths that only contain an excluded name', async () => {
    vol.fromJSON({
      '/content/en/api/index.mdx': 'API',
      '/content/en/guide/api/index.mdx': 'Guide API',
      '/content/en/rest-api/index.mdx': 'REST API',
      '/content/en/secret.md': 'Secret',
      '/content/en/not-secret.md': 'Not secret',
      '/content/zh/guide/index.mdx': '指南',
      '/content/en/guide/index.mdx': 'Guide',
    });

    const error = await checkLanguageParity({
      ...mockConfig,
      languageParity: { exclude: ['api', 'secret.md'] },
    }).catch((e: Error) => e.message);

    expect(error).toContain('- zh/rest-api/index.mdx');
    expect(error).toContain('- zh/not-secret.md');
    expect(error).not.toContain('- zh/secret.md');
    expect(error).not.toContain('/api/');
  });

  it('throw error when include non-existent file', async () => {
    vol.fromJSON({
      '/content/en/docs/exists.md': 'English content',
      '/content/zh/docs/exists.md': '中文内容',
    });

    const configWithNonExistentDir = {
      ...mockConfig,
      languageParity: {
        ...mockConfig.languageParity,
        include: ['docs', 'non-existent'],
      },
    };

    await expect(checkLanguageParity(configWithNonExistentDir)).rejects.toThrow(
      '/content/en/non-existent',
    );
  });
});
