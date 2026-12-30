import { unsafeCSSVarV2 } from '@blocksuite/affine/shared/theme';
import { css } from 'lit';

export const mermaidPreviewStyles = css`
  .mermaid-preview-loading {
    color: ${unsafeCSSVarV2('text/placeholder')};
    font-feature-settings:
      'liga' off,
      'clig' off;

    /* light/code/base */
    font-family: 'IBM Plex Mono';
    font-size: 12px;
    font-style: normal;
    font-weight: 400;
    line-height: normal;
  }

  .mermaid-preview-error,
  .mermaid-preview-fallback {
    color: ${unsafeCSSVarV2('button/error')};
    font-feature-settings:
      'liga' off,
      'clig' off;

    /* light/code/base */
    font-family: 'IBM Plex Mono';
    font-size: 12px;
    font-style: normal;
    font-weight: 400;
    line-height: normal;
  }

  .mermaid-preview-container {
    width: 100%;
    min-height: 300px;
    border: 1px solid ${unsafeCSSVarV2('layer/insideBorder/border')};
    border-radius: 8px;
    background: ${unsafeCSSVarV2('layer/background/primary')};
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    overflow: hidden;
    position: relative;
    cursor: grab;
  }

  .mermaid-preview-container:fullscreen {
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    min-height: 0;
    border: 0;
    border-radius: 0;
    padding: 32px;
  }

  .mermaid-preview-container:active {
    cursor: grabbing;
  }

  .mermaid-preview-svg {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.1s ease-out;
  }

  .mermaid-preview-svg > div {
    display: flex;
    justify-content: center;
    width: 100%;
    transform-origin: center;
  }

  .mermaid-preview-svg svg {
    transform-origin: center;
  }

  /* Mermaid does not centre the words of a round node in a mind map. */
  .mermaid-preview-svg .mindmap-node > .label[transform^='translate(0,'] text {
    text-anchor: middle;
  }

  .mermaid-preview-svg foreignObject {
    overflow: visible;
  }

  .mermaid-controls {
    position: absolute;
    top: 8px;
    right: 8px;
    display: flex;
    gap: 4px;
    z-index: 10;
  }

  .mermaid-control-button {
    width: 32px;
    height: 32px;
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

  .mermaid-control-button:hover {
    background: ${unsafeCSSVarV2('layer/background/hoverOverlay')};
    border-color: ${unsafeCSSVarV2('layer/insideBorder/primaryBorder')};
  }

  .mermaid-control-button:active {
    transform: scale(0.95);
  }

  .mermaid-control-button.disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .mermaid-scale-info {
    position: absolute;
    bottom: 8px;
    left: 8px;
    background: ${unsafeCSSVarV2('layer/background/overlayPanel')};
    border: 1px solid ${unsafeCSSVarV2('layer/insideBorder/border')};
    border-radius: 4px;
    padding: 4px 8px;
    font-size: 12px;
    color: ${unsafeCSSVarV2('text/secondary')};
    z-index: 10;
  }
`;
