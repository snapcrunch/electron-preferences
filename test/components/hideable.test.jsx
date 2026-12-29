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
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <HideableComponent field={{ key: 'name' }} allPreferences={{}}>
        <div>Visible Content</div>
      </HideableComponent>
    );

    expect(screen.getByText('Visible Content')).toBeInTheDocument();
    expect(errorSpy).not.toHaveBeenCalled();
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

  it('uses main-process hiddenMap when _hideFunctionId is present', () => {
    const field = {
      key: 'gender',
      _hideFunctionId: 'field:0:0:1',
    };

    const { rerender } = render(
      <HideableComponent
        field={field}
        allPreferences={{}}
        hiddenMap={{ 'field:0:0:1': true }}
      >
        <div>Hidden Via Main</div>
      </HideableComponent>
    );

    expect(screen.queryByText('Hidden Via Main')).not.toBeInTheDocument();

    rerender(
      <HideableComponent
        field={field}
        allPreferences={{}}
        hiddenMap={{ 'field:0:0:1': false }}
      >
        <div>Hidden Via Main</div>
      </HideableComponent>
    );

    expect(screen.getByText('Hidden Via Main')).toBeInTheDocument();
  });

  it('ignores prototype keys and missing hiddenMap entries safely', () => {
    const { rerender } = render(
      <HideableComponent
        field={{ key: 'proto', _hideFunctionId: 'toString' }}
        allPreferences={{}}
        hiddenMap={{}}
      >
        <div>Proto Safe</div>
      </HideableComponent>
    );

    expect(screen.getByText('Proto Safe')).toBeInTheDocument();

    rerender(
      <HideableComponent
        field={{ key: 'missing', _hideFunctionId: 'field:0:0:9' }}
        allPreferences={{}}
      >
        <div>Proto Safe</div>
      </HideableComponent>
    );

    expect(screen.getByText('Proto Safe')).toBeInTheDocument();
  });
});
