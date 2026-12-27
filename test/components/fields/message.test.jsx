// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import MessageField from '../../../src/app/components/main/components/group/components/fields/message/index.jsx';

describe('MessageField', () => {
  beforeEach(() => {
    delete globalThis.__xss;
  });

  afterEach(() => {
    delete globalThis.__xss;
  });

  it('renders heading and HTML content', () => {
    const field = {
      key: 'notice',
      type: 'message',
      heading: 'Important Notice',
      content: '<p>Hello <strong>world</strong></p>',
    };

    render(<MessageField field={field} />);

    expect(screen.getByText('Important Notice')).toBeInTheDocument();
    expect(screen.getByText('world').tagName).toBe('STRONG');
  });

  it('returns null when neither heading nor content is provided', () => {
    const { container } = render(<MessageField field={{ type: 'message' }} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders safely for null, empty, and numeric content values and escapes heading HTML', () => {
    const { container, rerender } = render(
      <MessageField
        field={{ key: 'title-only', type: 'message', heading: 'Title Only' }}
      />
    );

    expect(screen.getByText('Title Only')).toBeInTheDocument();
    expect(container.querySelector('.field-content').innerHTML).toBe('');

    rerender(
      <MessageField
        field={{
          key: 'null-content',
          type: 'message',
          heading: '<script>window.__xss = true;</script>',
          content: null,
        }}
      />
    );
    expect(
      screen.getByText('<script>window.__xss = true;</script>')
    ).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('.field-content').innerHTML).toBe('');

    rerender(
      <MessageField
        field={{
          key: 'empty-content',
          type: 'message',
          heading: 'Empty',
          content: '',
        }}
      />
    );
    expect(container.querySelector('.field-content').innerHTML).toBe('');

    rerender(
      <MessageField
        field={{
          key: 'zero-content',
          type: 'message',
          heading: 'Count',
          content: 0,
        }}
      />
    );
    expect(container.querySelector('.field-content').textContent).toBe('0');
    expect(globalThis.__xss).toBeUndefined();
  });

  it('sanitizes XSS payloads, embedded style/form tags, and unsafe URLs while preserving safe HTML markup', () => {
    const field = {
      key: 'xss-check',
      type: 'message',
      heading: 'Sanitized Notice',
      content:
        '<p class="lead" style="color: green;">Safe <em>text</em> and ' +
        '<a href="https://example.com" target="_blank">link</a></p>' +
        '<style>body { display: none !important; }</style>' +
        '<div><style>@import url(https://evil.example/x.css);</style><span>kept</span></div>' +
        '<form action="https://evil.example"><input name="secret" /><button>Send</button></form>' +
        '<script>window.__xss = true;</script>' +
        '<img src="x" onerror="window.__xss = true" alt="pic" />' +
        '<a href="javascript:alert(1)">bad link</a>' +
        '<a href="  JaVaScRiPt:alert(1)">mixed case link</a>' +
        '<a href="&#106;avascript:alert(1)">entity link</a>' +
        '<a href="data:text/html,<script>window.__xss=true</script>">data link</a>' +
        '<a href="file:///etc/passwd">file link</a>' +
        '<iframe src="https://evil.example"></iframe>' +
        '<object data="https://evil.example"></object>' +
        '<embed src="https://evil.example" />' +
        '<meta http-equiv="refresh" content="0;url=https://evil.example" />' +
        '<base href="https://evil.example/" />' +
        '<link rel="stylesheet" href="https://evil.example/a.css" />' +
        '<svg onload="window.__xss = true"><style>body{display:none}</style><circle r="5" /></svg>',
    };

    const { container } = render(<MessageField field={field} />);
    const contentEl = container.querySelector('.field-content');

    expect(screen.getByText('text').tagName).toBe('EM');
    expect(screen.getByText('kept')).toBeInTheDocument();

    const safeParagraph = contentEl.querySelector('p.lead');
    expect(safeParagraph).not.toBeNull();
    expect(safeParagraph.getAttribute('style')).toContain('color: green');

    const safeLink = screen.getByRole('link', { name: 'link' });
    expect(safeLink).toHaveAttribute('href', 'https://example.com');
    expect(safeLink.getAttribute('target')).toBeNull();

    expect(contentEl.querySelector('script')).toBeNull();
    expect(contentEl.querySelector('style')).toBeNull();
    expect(contentEl.querySelector('form')).toBeNull();
    expect(contentEl.querySelector('iframe')).toBeNull();
    expect(contentEl.querySelector('object')).toBeNull();
    expect(contentEl.querySelector('embed')).toBeNull();
    expect(contentEl.querySelector('meta')).toBeNull();
    expect(contentEl.querySelector('base')).toBeNull();
    expect(contentEl.querySelector('link')).toBeNull();
    expect(contentEl.innerHTML).not.toContain('display: none');
    expect(contentEl.innerHTML).not.toContain('@import');

    const img = contentEl.querySelector('img');
    expect(img).not.toBeNull();
    expect(img.getAttribute('onerror')).toBeNull();

    for (const badLabel of [
      'bad link',
      'mixed case link',
      'entity link',
      'data link',
      'file link',
    ]) {
      expect(screen.getByText(badLabel).getAttribute('href')).toBeNull();
    }

    const svg = contentEl.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('onload')).toBeNull();
    expect(svg.querySelector('style')).toBeNull();

    expect(globalThis.__xss).toBeUndefined();
  });
});
