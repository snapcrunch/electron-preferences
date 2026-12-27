// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';

describe('Renderer App (src/app/index.jsx)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    Element.prototype.scrollTo = vi.fn();
    document.body.innerHTML = '<div id="window"></div>';

    globalThis.api = {
      getSections: vi.fn(() => [
        {
          id: 'about',
          label: 'About',
          icon: 'single-01',
          form: {
            groups: [
              {
                label: 'Identity',
                fields: [
                  { label: 'First Name', key: 'firstName', type: 'text' },
                ],
              },
            ],
          },
        },
        {
          id: 'disabled-section',
          label: 'Disabled',
          icon: 'lock',
          enabled: false,
          form: { groups: [] },
        },
        {
          id: 'notes',
          label: 'Notes',
          icon: 'folder-15',
          form: {
            groups: [
              {
                label: 'Notes Group',
                fields: [
                  { label: 'Note Title', key: 'title', type: 'text' },
                  { label: 'Token', key: 'token', type: 'secret' },
                ],
              },
            ],
          },
        },
      ]),
      getPreferences: vi.fn(() => ({
        about: { firstName: 'Ada' },
      })),
      getConfig: vi.fn(() => ({
        debounce: 100,
      })),
      setPreferences: vi.fn(),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    delete globalThis.api;
    document.body.innerHTML = '';
  });

  it('mounts into #window, filters disabled sections, switches sections, and debounces preference saves', async () => {
    await import('../../src/app/index.jsx');

    expect(screen.getByRole('tab', { name: 'About' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('tab', { name: 'Notes' })).toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: 'Disabled' })
    ).not.toBeInTheDocument();

    const nameInput = screen.getByLabelText('First Name');
    expect(nameInput).toHaveValue('Ada');

    fireEvent.change(nameInput, { target: { value: 'Grace' } });
    expect(globalThis.api.setPreferences).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(globalThis.api.setPreferences).toHaveBeenCalledTimes(1);
    expect(globalThis.api.setPreferences).toHaveBeenCalledWith({
      about: { firstName: 'Grace' },
      notes: {},
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    expect(screen.getByLabelText('Note Title')).toBeInTheDocument();
  });

  it('hides the page from screen readers while a modal is open', async () => {
    await import('../../src/app/index.jsx');
    const appRoot = document.querySelector('#window');

    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    expect(appRoot).not.toHaveAttribute('aria-hidden');

    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(appRoot).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
