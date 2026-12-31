import { unsafeCSSVarV2 } from '@blocksuite/affine-shared/theme';
import { SignalWatcher, WithDisposable } from '@blocksuite/global/lit';
import { DownloadIcon, InvisibleIcon, ViewIcon } from '@blocksuite/icons/lit';
import { css, html, LitElement } from 'lit';
import { property } from 'lit/decorators.js';

import type { CodeBlockComponent } from '../code-block';
import type { CodeBlockPreviewContext } from '../code-preview-extension';
import { type DiagramFileType, downloadDiagram } from './download-diagram';

/** The row below the picture of a diagram. */
export class CodePreviewActions extends WithDisposable(
  SignalWatcher(LitElement)
) {
  static override styles = css`
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 8px;
    }

    button {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 8px;
      border: none;
      border-radius: 4px;
      background: transparent;
      color: ${unsafeCSSVarV2('text/primary')};
      font-family: Inter;
      font-size: 12px;
      font-weight: 500;
      line-height: 20px;
      cursor: pointer;
    }

    button:hover {
      background: ${unsafeCSSVarV2('layer/background/hoverOverlay')};
    }

    button svg {
      width: 16px;
      height: 16px;
      color: ${unsafeCSSVarV2('icon/primary')};
    }

    .toggle-code {
      margin-right: auto;
    }
  `;

  private readonly _toggleCode = () => {
    this.blockComponent.setPreviewCodeState(
      !this.blockComponent.previewCode$.value
    );
  };

  private async _download(type: DiagramFileType) {
    const { model, notificationService } = this.blockComponent;
    const { lang, renderSvg } = this.previewContext;
    if (!renderSvg) return;

    try {
      const svg = await renderSvg(model.props.text.toString());
      await downloadDiagram(svg, `${lang}-diagram`, type);
    } catch (error) {
      console.error('Failed to download the diagram:', error);
      notificationService?.notify({
        title: 'Could not download the diagram',
        message: error instanceof Error ? error.message : String(error),
        accent: 'error',
      });
    }
  }

  private _downloadButton(type: DiagramFileType) {
    const label = type.toUpperCase();
    return html`<button
      type="button"
      data-testid="download-diagram-${type}"
      title="Download as ${label}"
      aria-label="Download as ${label}"
      @click=${() => this._download(type)}
    >
      ${DownloadIcon()} ${label}
    </button>`;
  }

  override render() {
    const showsCode = this.blockComponent.previewCode$.value;

    return html`
      <button
        type="button"
        class="toggle-code"
        data-testid="toggle-diagram-code"
        aria-expanded=${showsCode}
        @click=${this._toggleCode}
      >
        ${showsCode ? InvisibleIcon() : ViewIcon()}
        ${showsCode ? 'Hide Code' : 'Show Code'}
      </button>
      ${this._downloadButton('svg')} ${this._downloadButton('png')}
    `;
  }

  @property({ attribute: false })
  accessor blockComponent!: CodeBlockComponent;

  @property({ attribute: false })
  accessor previewContext!: CodeBlockPreviewContext;
}
