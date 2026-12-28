// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Group from '../../src/app/components/main/components/group/index.jsx';

describe('Group', () => {
  it('renders group label, maps known field types, skips unknown types, and applies field hideFunction', () => {
    const onFieldChange = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const group = {
      label: 'Profile',
      fields: [
        { label: 'First Name', key: 'firstName', type: 'text' },
        { label: 'Age', key: 'age', type: 'number' },
        { label: 'Unknown', key: 'unknown', type: 'nonexistent' },
        {
          label: 'Hidden Field',
          key: 'hidden',
          type: 'text',
          hideFunction: (prefs) => !prefs.showHidden,
        },
      ],
    };

    try {
      render(
        <Group
          groupId="about"
          group={group}
          preferences={{ firstName: 'Ada', age: '36' }}
          allPreferences={{ showHidden: false }}
          onFieldChange={onFieldChange}
        />
      );

      expect(screen.getByText('Profile')).toBeInTheDocument();
      expect(screen.getByLabelText('First Name')).toHaveValue('Ada');
      expect(screen.getByLabelText('Age')).toHaveAttribute('type', 'number');
      expect(screen.queryByText('Unknown')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Hidden Field')).not.toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('First Name'), {
        target: { value: 'Grace' },
      });
      expect(onFieldChange).toHaveBeenCalledWith('firstName', 'Grace');
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('omits group-label element when group has no label', () => {
    const { container } = render(
      <Group
        groupId="plain"
        group={{
          fields: [{ heading: 'Notice', content: 'Hello', type: 'message' }],
        }}
        preferences={{}}
        allPreferences={{}}
        onFieldChange={vi.fn()}
      />
    );

    expect(container.querySelector('.group-label')).toBeNull();
    expect(screen.getByText('Notice')).toBeInTheDocument();
  });
});
