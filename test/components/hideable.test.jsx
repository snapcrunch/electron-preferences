// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import HideableComponent from '../../src/app/components/generic/hideable/index.jsx';

describe('HideableComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders children when no hideFunction is defined', () => {
    render(
      <HideableComponent field={{ key: 'name' }} allPreferences={{}}>
        <div>Visible Content</div>
      </HideableComponent>
    );

    expect(screen.getByText('Visible Content')).toBeInTheDocument();
  });

  it('hides children when hideFunction returns truthy and shows when falsy', () => {
    const field = {
      key: 'gender',
      hideFunction: (prefs) => !prefs.about?.enableGender,
    };

    const { rerender } = render(
      <HideableComponent
        field={field}
        allPreferences={{ about: { enableGender: false } }}
      >
        <div>Gender Field</div>
      </HideableComponent>
    );

    expect(screen.queryByText('Gender Field')).not.toBeInTheDocument();

    rerender(
      <HideableComponent
        field={field}
        allPreferences={{ about: { enableGender: true } }}
      >
        <div>Gender Field</div>
      </HideableComponent>
    );

    expect(screen.getByText('Gender Field')).toBeInTheDocument();
  });

  it('catches errors thrown by hideFunction, logs them, and renders children as fallback', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const field = {
      key: 'broken',
      hideFunction() {
        throw new Error('boom');
      },
    };

    render(
      <HideableComponent field={field} allPreferences={{ a: 1 }}>
        <div>Fallback Content</div>
      </HideableComponent>
    );

    expect(screen.getByText('Fallback Content')).toBeInTheDocument();
    expect(errorSpy).toHaveBeenCalled();
  });
});
