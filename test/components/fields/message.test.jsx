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
});
