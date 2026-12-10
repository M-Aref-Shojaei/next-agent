import { params } from '@nanostores/i18n'

/** The Design system panel: loading a brand or a scanned project as variables. */
export const designSystemMessageDefaults = {
  title: 'Design system',
  toggle: 'Design system',
  close: 'Close the design system panel',
  empty: 'No design system yet. Scan a project or pick a brand to load it as variables.',
  scanTitle: 'Scan a project',
  scanDescription:
    'Pick a folder. Its CSS tokens become a variable collection named after the folder.',
  scanAction: 'Choose folder…',
  scanning: 'Reading the project…',
  brandsTitle: 'Pick a brand',
  searchBrands: 'Search brands',
  loadingBrands: 'Loading brands…',
  noBrands: 'No brands match',
  useBrand: params('Use {brand}'),
  currentTitle: 'Current design system',
  originBrand: 'Brand',
  originProject: 'Project',
  loadedSummary: params('Tokens in {collection}: {count}'),
  skippedSummary: params('Values left out: {count}'),
  openVariables: 'Open variables',
  desktopOnly: 'Scanning a folder and the brand catalog need the desktop app.',
  errorTitle: 'The design system could not be loaded',
  errorDetails: 'Details',
  errorNoCss: 'No CSS was found in that folder.',
  errorNoTokens: 'The CSS has no custom properties that variables can hold.',
  errorBuilderFailed: 'The design builder failed.',
  errorBuilderMissing:
    'The design builder is not available. It runs from the repository and needs Rust.',
  errorBrandNotFound: 'That brand is not in the catalog.',
  errorUnavailable: 'Design systems are not available here.',
  errorInvalid: 'The tokens could not be loaded as variables.'
} as const
