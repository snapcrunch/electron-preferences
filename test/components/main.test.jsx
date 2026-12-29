// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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

  it('renders visible groups for the active section and respects group hideFunction', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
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
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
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

  it('renders an empty tabpanel safely when activeSection is null or does not match any section', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const { rerender } = render(
        <Main
          sections={sections}
          activeSection={null}
          preferences={{}}
          onFieldChange={vi.fn()}
        />
      );

      expect(screen.getByRole('tabpanel')).toBeEmptyDOMElement();

      rerender(
        <Main
          sections={[]}
          activeSection="missing-section"
          preferences={{}}
          onFieldChange={vi.fn()}
        />
      );

      expect(screen.getByRole('tabpanel')).toBeEmptyDOMElement();
      expect(Element.prototype.scrollTo).toHaveBeenCalledWith({ top: 0 });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('forwards the rendered section id as the third argument to onFieldChange', () => {
    const onFieldChange = vi.fn();
    const { rerender } = render(
      <Main
        sections={sections}
        activeSection="about"
        preferences={{ about: { name: 'Ada' }, other: { phone: '555-1234' } }}
        onFieldChange={onFieldChange}
      />
    );

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Grace' },
    });
    expect(onFieldChange).toHaveBeenCalledTimes(1);
    expect(onFieldChange).toHaveBeenCalledWith('name', 'Grace', 'about');

    rerender(
      <Main
        sections={sections}
        activeSection="other"
        preferences={{ about: { name: 'Grace' }, other: { phone: '555-1234' } }}
        onFieldChange={onFieldChange}
      />
    );

    fireEvent.change(screen.getByLabelText('Phone'), {
      target: { value: '555-9999' },
    });
    expect(onFieldChange).toHaveBeenCalledTimes(2);
    expect(onFieldChange).toHaveBeenLastCalledWith(
      'phone',
      '555-9999',
      'other'
    );
  });
});
