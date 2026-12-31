import { CodeBlockPreviewExtension } from '@blocksuite/affine/blocks/code';
import { SignalWatcher, WithDisposable } from '@blocksuite/affine/global/lit';
import type { CodeBlockModel } from '@blocksuite/affine/model';
import { unsafeCSSVarV2 } from '@blocksuite/affine/shared/theme';
import { ShadowlessElement } from '@blocksuite/std';
import { css, html } from 'lit';
import { property, state } from 'lit/decorators.js';

import { renderAsciiSvg } from './ascii-svg';

const RENDER_DEBOUNCE_MS = 100;

export const CodeBlockAsciiPreview = CodeBlockPreviewExtension(
  'ascii',
  model => html`<ascii-preview .model=${model}></ascii-preview>`,
  renderAsciiSvg
);

export class AsciiPreview extends SignalWatcher(
  WithDisposable(ShadowlessElement)
) {
  static override styles = css`
    /* A page can have another theme than the app: the nearest one counts. */
    [data-theme='light'] {
      --ascii-preview-filter: none;
    }

    [data-theme='dark'] {
      --ascii-preview-filter: invert(1);
    }

    .ascii-preview-container {
      padding: 16px;
      border: 1px solid ${unsafeCSSVarV2('layer/insideBorder/border')};
      border-radius: 8px;
      background: ${unsafeCSSVarV2('layer/background/primary')};
      overflow-x: auto;
    }

    .ascii-preview-image {
      display: block;
      max-width: 100%;
      margin: 0 auto;
      filter: var(--ascii-preview-filter);
    }

    /* On a phone a wide drawing scrolls, its words would be too small. */
    @media (max-width: 600px) {
      .ascii-preview-image {
        max-width: none;
      }
    }

    /* Paper is white, whatever the theme is. */
    @media print {
      .ascii-preview-image {
        filter: none;
      }
    }

    .ascii-preview-hint {
      color: ${unsafeCSSVarV2('text/placeholder')};
      font-size: 12px;
    }

    .ascii-preview-error {
      color: ${unsafeCSSVarV2('button/error')};
      font-size: 12px;
    }
  `;

  @property({ attribute: false })
  accessor model!: CodeBlockModel;

  @state()
  accessor source: string | null = null;

  @state()
  accessor errorMessage: string | null = null;

  override firstUpdated() {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    this.disposables.add(
      this.model.props.text$.subscribe(() => {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
          this._draw().catch(console.error);
        }, RENDER_DEBOUNCE_MS);
      })
    );
    this.disposables.add(() => clearTimeout(timeout));
  }

  private async _draw() {
    const code = this.model.props.text.toString();
    try {
      this.source = code.trim()
        ? `data:image/svg+xml,${encodeURIComponent(await renderAsciiSvg(code))}`
        : null;
      this.errorMessage = null;
    } catch (error) {
      console.error('ASCII preview failed:', error);
      this.errorMessage =
        error instanceof Error ? error.message : String(error);
    }
  }

  override render() {
    if (this.errorMessage !== null) {
      return html`<div class="ascii-preview-error">
        Could not draw the diagram: ${this.errorMessage}
      </div>`;
    }
    if (!this.source) {
      return html`<div class="ascii-preview-hint">
        Enter an ASCII diagram to preview.
      </div>`;
    }
    return html`<div class="ascii-preview-container">
      <img
        class="ascii-preview-image"
        alt="ASCII diagram"
        src=${this.source}
        @error=${() => {
          this.errorMessage = 'The code has characters that cannot be drawn.';
        }}
      />
    </div>`;
  }
}

export function effects() {
  customElements.define('ascii-preview', AsciiPreview);
}

declare global {
  interface HTMLElementTagNameMap {
    'ascii-preview': AsciiPreview;
  }
}
