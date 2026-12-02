import { theme, type ThemeConfig } from 'antd';

/**
 * Design systém „Matchday“: plochý tmavý vzhled bez gradientů a stínů.
 * Jediný výrazný akcent (limetková), neutrální grafitové plochy, hierarchie
 * přes rámečky a typografii. Stejné hodnoty jsou jako CSS proměnné v index.css.
 */
export const palette = {
  bg: '#0c0d0f',
  surface: '#15171a',
  elevated: '#1c1f23',
  border: '#272a30',
  borderStrong: '#363a42',
  text: '#edeef0',
  textSecondary: '#9ba1a9',
  accent: '#c8f031',
  accentInk: '#0c0d0f',
  success: '#3dd68c',
  error: '#f2555a',
  warning: '#f5b544',
  info: '#5aa9ff',
} as const;

export const fonts = {
  body: "'Inter Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  display: "'Space Grotesk Variable', 'Inter Variable', system-ui, sans-serif",
} as const;

export const appTheme: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  hashed: false,
  token: {
    colorPrimary: palette.accent,
    colorSuccess: palette.success,
    colorError: palette.error,
    colorWarning: palette.warning,
    colorInfo: palette.info,
    colorLink: palette.accent,
    colorLinkHover: '#dbf76f',
    colorBgBase: palette.bg,
    colorBgLayout: palette.bg,
    colorBgContainer: palette.surface,
    colorBgElevated: palette.elevated,
    colorBorder: palette.borderStrong,
    colorBorderSecondary: palette.border,
    colorText: palette.text,
    colorTextSecondary: palette.textSecondary,
    fontFamily: fonts.body,
    fontSize: 15,
    borderRadius: 10,
    borderRadiusLG: 14,
    borderRadiusSM: 6,
    controlHeight: 38,
    controlHeightLG: 46,
    lineWidthFocus: 2,
    // Plochý vzhled: žádné stíny ani „vlny“ po kliknutí.
    boxShadow: 'none',
    boxShadowSecondary: `0 0 0 1px ${palette.border}`,
    boxShadowTertiary: 'none',
    wireframe: false,
    motionDurationMid: '0.15s',
    motionDurationSlow: '0.2s',
  },
  components: {
    Button: {
      primaryColor: palette.accentInk,
      primaryShadow: 'none',
      defaultShadow: 'none',
      dangerShadow: 'none',
      fontWeight: 600,
      defaultBg: palette.elevated,
      defaultBorderColor: palette.borderStrong,
    },
    Card: {
      headerFontSize: 16,
      colorBorderSecondary: palette.border,
    },
    Segmented: {
      itemSelectedBg: palette.accent,
      itemSelectedColor: palette.accentInk,
      trackBg: palette.surface,
      trackPadding: 3,
    },
    Statistic: {
      contentFontSize: 28,
      titleFontSize: 13,
    },
    Table: {
      headerBg: palette.surface,
      rowHoverBg: palette.elevated,
    },
    Tag: {
      defaultBg: palette.elevated,
    },
    Timeline: {
      dotBg: palette.surface,
    },
    Input: { activeShadow: 'none' },
    Select: { activeOutlineColor: 'transparent' },
  },
};
