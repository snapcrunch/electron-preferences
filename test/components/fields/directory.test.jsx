// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DirectoryField from '../../../src/app/components/main/components/group/components/fields/directory/index.jsx';

describe('DirectoryField', () => {
  beforeEach(() => {
    globalThis.api = {
      showOpenDialog: vi.fn(),
    };
  });

  afterEach(() => {
    delete globalThis.api;
  });

  it('renders "None" when unset and calls onChange with selected folder path', () => {
    globalThis.api.showOpenDialog.mockReturnValue(['/home/user/notes']);
    const onChange = vi.fn();
    const field = {
      label: 'Notes Folder',
      key: 'folder',
      type: 'directory',
      help: 'Where notes live',
      dontAddToRecent: true,
    };

    render(<DirectoryField field={field} onChange={onChange} />);

    expect(screen.getByText(/Folder:.*None/)).toBeInTheDocument();
    expect(screen.getByText('Where notes live')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Choose a Folder' }));

    expect(globalThis.api.showOpenDialog).toHaveBeenCalledWith({
      properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'],
    });
    expect(onChange).toHaveBeenCalledWith('/home/user/notes');
  });

  it('supports multiSelections and ignores canceled dialogs', () => {
    const onChange = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const field = {
      label: 'Folders',
      key: 'folders',
      type: 'directory',
      multiSelections: true,
      noResolveAliases: true,
      treatPackageAsDirectory: true,
    };

    try {
      render(
        <DirectoryField
          field={field}
          value={['/a', '/b']}
          onChange={onChange}
        />
      );

      expect(screen.getByText('/a')).toBeInTheDocument();
      expect(screen.getByText('/b')).toBeInTheDocument();

      globalThis.api.showOpenDialog.mockReturnValueOnce(undefined);
      fireEvent.click(
        screen.getByRole('button', { name: 'Choose other Folders' })
      );
      expect(onChange).not.toHaveBeenCalled();

      globalThis.api.showOpenDialog.mockReturnValueOnce(['/c', '/d']);
      fireEvent.click(
        screen.getByRole('button', { name: 'Choose other Folders' })
      );
      expect(globalThis.api.showOpenDialog).toHaveBeenLastCalledWith({
        properties: [
          'openDirectory',
          'createDirectory',
          'multiSelections',
          'noResolveAliases',
          'treatPackageAsDirectory',
        ],
      });
      expect(onChange).toHaveBeenCalledWith(['/c', '/d']);
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
