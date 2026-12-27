// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import Main from '../../src/app/components/main/index.jsx';

const sections = [
  {
    id: 'about',
    label: 'About',
    form: {
      groups: [
        {
          label: 'Visible Group',
          fields: [{ label: 'Name', key: 'name', type: 'text' }],
        },
        {
          label: 'Hidden Group',
          hideFunction: (prefs) => Boolean(prefs.hideExtra),
          fields: [{ label: 'Extra', key: 'extra', type: 'text' }],
        },
      ],
    },
  },
  {
    id: 'other',
    label: 'Other',
    form: {
      groups: [
        {
          label: 'Other Group',
          fields: [{ label: 'Phone', key: 'phone', type: 'text' }],
        },
      ],
    },
  },
];

describe('Main', () => {
  beforeEach(() => {
    Element.prototype.scrollTo = vi.fn();
  });

  it('gives React a key for each group', () => {
    // First in this file, because React warns only once
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <Main
        sections={sections}
        activeSection="about"
        preferences={{ about: {}, other: {} }}
        onFieldChange={vi.fn()}
      />
    );

    const warnings = errorSpy.mock.calls.filter((call) =>
      call.join(' ').includes('unique "key" prop')
    );
    expect(warnings).toEqual([]);
    errorSpy.mockRestore();
  });

  it('renders visible groups for the active section and respects group hideFunction', () => {
    render(
      <Main
        sections={sections}
        activeSection="about"
        preferences={{ about: { name: 'Ada' }, other: {}, hideExtra: true }}
        onFieldChange={vi.fn()}
      />
    );

    expect(screen.getByText('Visible Group')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Ada')).toBeInTheDocument();
    expect(screen.queryByText('Hidden Group')).not.toBeInTheDocument();
  });

  it('switches displayed groups and scrolls to top when activeSection changes', () => {
    const props = {
      sections,
      activeSection: 'about',
      preferences: { about: { name: 'Ada' }, other: { phone: '555-1234' } },
      onFieldChange: vi.fn(),
    };

    const { rerender } = render(<Main {...props} />);
    expect(Element.prototype.scrollTo).not.toHaveBeenCalled();

    rerender(<Main {...props} activeSection="other" />);

    expect(screen.getByText('Other Group')).toBeInTheDocument();
    expect(screen.getByDisplayValue('555-1234')).toBeInTheDocument();
    expect(Element.prototype.scrollTo).toHaveBeenCalledWith({ top: 0 });
  });
});
