// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import MessageField from '../../../src/app/components/main/components/group/components/fields/message/index.jsx';

describe('MessageField', () => {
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

  it('renders safely when heading is provided without content', () => {
    const { container } = render(
      <MessageField
        field={{ key: 'title-only', type: 'message', heading: 'Title Only' }}
      />
    );

    expect(screen.getByText('Title Only')).toBeInTheDocument();
    expect(container.querySelector('.field-content').innerHTML).toBe('');
  });

  it('sanitizes XSS payloads while preserving safe HTML markup', () => {
    const field = {
      key: 'xss-check',
      type: 'message',
      heading: 'Sanitized Notice',
      content:
        '<p>Safe <em>text</em> and <a href="https://example.com">link</a></p>' +
        '<script>window.__xss = true;</script>' +
        '<img src="x" onerror="window.__xss = true" alt="pic" />' +
        '<a href="javascript:alert(1)">bad link</a>' +
        '<iframe src="https://evil.example"></iframe>' +
        '<svg onload="window.__xss = true"></svg>',
    };

    const { container } = render(<MessageField field={field} />);
    const contentEl = container.querySelector('.field-content');

    expect(screen.getByText('text').tagName).toBe('EM');
    expect(screen.getByRole('link', { name: 'link' })).toHaveAttribute(
      'href',
      'https://example.com'
    );

    expect(contentEl.querySelector('script')).toBeNull();
    expect(contentEl.querySelector('iframe')).toBeNull();

    const img = contentEl.querySelector('img');
    expect(img).not.toBeNull();
    expect(img.getAttribute('onerror')).toBeNull();

    const badLink = screen.getByText('bad link');
    expect(badLink.getAttribute('href')).toBeNull();

    const svg = contentEl.querySelector('svg');
    if (svg) {
      expect(svg.getAttribute('onload')).toBeNull();
    }

    expect(globalThis.__xss).toBeUndefined();
  });
});
