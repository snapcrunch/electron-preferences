// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FileField from '../../../src/app/components/main/components/group/components/fields/file/index.jsx';

describe('FileField', () => {
  beforeEach(() => {
    globalThis.api = {
      showOpenDialog: vi.fn(),
    };
  });

  afterEach(() => {
    delete globalThis.api;
  });

  it('renders default state, passes filters/properties to showOpenDialog, and emits single file path', () => {
    globalThis.api.showOpenDialog.mockReturnValue(['/tmp/photo.png']);
    const onChange = vi.fn();
    const filters = [{ name: 'Images', extensions: ['png', 'jpg'] }];
    const field = {
      label: 'Avatar',
      key: 'avatar',
      type: 'file',
      buttonLabel: 'Pick Image',
      filters,
      showHiddenFiles: true,
      dontAddToRecent: true,
    };

    render(<FileField field={field} onChange={onChange} />);

    expect(screen.getByText(/File:.*None/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pick Image' }));

    expect(globalThis.api.showOpenDialog).toHaveBeenCalledWith({
      properties: ['openFile', 'showHiddenFiles', 'dontAddToRecent'],
      filters,
    });
    expect(onChange).toHaveBeenCalledWith('/tmp/photo.png');
  });

  it('renders multiple selected files and emits array when multiSelections is enabled', () => {
    globalThis.api.showOpenDialog.mockReturnValue(['/tmp/1.png', '/tmp/2.png']);
    const onChange = vi.fn();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const field = {
      label: 'Images',
      key: 'images',
      type: 'file',
      multiSelections: true,
    };

    try {
      render(
        <FileField field={field} value={['/tmp/old.png']} onChange={onChange} />
      );

      expect(screen.getByText('/tmp/old.png')).toBeInTheDocument();
      fireEvent.click(
        screen.getByRole('button', { name: 'Choose other Files' })
      );

      expect(globalThis.api.showOpenDialog).toHaveBeenCalledWith({
        properties: ['openFile', 'multiSelections'],
        filters: undefined,
      });
      expect(onChange).toHaveBeenCalledWith(['/tmp/1.png', '/tmp/2.png']);
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
