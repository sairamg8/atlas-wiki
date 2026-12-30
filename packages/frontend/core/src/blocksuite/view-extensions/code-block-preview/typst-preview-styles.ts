import { unsafeCSSVarV2 } from '@blocksuite/affine/shared/theme';
import { css } from 'lit';

export const typstPreviewStyles = css`
  .typst-preview-loading {
    color: ${unsafeCSSVarV2('text/placeholder')};
    font-family: 'IBM Plex Mono';
    font-size: 12px;
    line-height: 18px;
    padding: 12px;
    text-align: center;
  }

  .typst-preview-error,
  .typst-preview-fallback {
    color: ${unsafeCSSVarV2('button/error')};
    font-family: 'IBM Plex Mono';
    font-size: 12px;
    line-height: 18px;
    padding: 12px;
    text-align: center;
  }

  details.typst-error-details {
    margin-top: 8px;
    text-align: left;
    border: 1px dashed ${unsafeCSSVarV2('layer/insideBorder/border')};
    border-radius: 6px;
    padding: 8px;
    background: ${unsafeCSSVarV2('layer/background/secondary')};
    color: ${unsafeCSSVarV2('text/secondary')};
    font-family: 'IBM Plex Mono';
    font-size: 12px;
    line-height: 18px;
  }

  .typst-error-text {
    white-space: pre-wrap;
    word-break: break-word;
    user-select: text;
  }

  .typst-copy-row {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-top: 6px;
  }

  .typst-copy-button {
    padding: 6px 8px;
    border-radius: 4px;
    border: 1px solid ${unsafeCSSVarV2('layer/insideBorder/border')};
    background: ${unsafeCSSVarV2('layer/background/primary')};
    color: ${unsafeCSSVarV2('text/primary')};
    cursor: pointer;
    font-size: 12px;
    transition: background 0.2s ease;
  }

  .typst-copy-button:hover {
    background: ${unsafeCSSVarV2('layer/background/hoverOverlay')};
  }

  .typst-preview-container {
    width: 100%;
    min-height: 300px;
    max-height: 600px;
    border: 1px solid ${unsafeCSSVarV2('layer/insideBorder/border')};
    border-radius: 8px;
    background: ${unsafeCSSVarV2('layer/background/primary')};
    padding: 12px;
    overflow: auto;
    position: relative;
    cursor: grab;
  }

  .typst-preview-svg {
    width: 100%;
    transform-origin: center;
    transition: transform 0.15s ease-out;
    display: inline-block;
  }

  .typst-preview-svg > div {
    display: flex;
    justify-content: center;
    width: 100%;
    transform-origin: center;
  }

  /* A page is a sheet of paper: its words are black in the dark theme too. */
  .typst-preview-svg svg {
    max-width: 100%;
    height: auto;
    background: white;
  }

  .typst-controls {
    position: absolute;
    top: 8px;
    right: 8px;
    display: flex;
    gap: 4px;
    z-index: 10;
  }

  .typst-control-button {
    width: 28px;
    height: 28px;
    border: 1px solid ${unsafeCSSVarV2('layer/insideBorder/border')};
    border-radius: 4px;
    background: ${unsafeCSSVarV2('layer/background/primary')};
    color: ${unsafeCSSVarV2('text/primary')};
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    transition: all 0.2s ease;
  }

  .typst-control-button:hover {
    background: ${unsafeCSSVarV2('layer/background/hoverOverlay')};
    border-color: ${unsafeCSSVarV2('layer/insideBorder/primaryBorder')};
  }

  .typst-control-button:active {
    transform: scale(0.96);
  }
`;
