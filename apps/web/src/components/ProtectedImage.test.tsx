/**
@jest-environment jsdom
*/
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render, screen, waitFor } from '@testing-library/react';

import { api } from '@/lib/api';
import { ApiError } from '@/lib/api-error';

import { ProtectedImage } from './ProtectedImage';

const requestBlob = jest.spyOn(api, 'requestBlob');
const createObjectURL = jest.fn<(blob: Blob) => string>(() => 'blob:image-1');
const revokeObjectURL = jest.fn<(url: string) => void>();

beforeEach(() => {
  // jsdom has no object URLs.
  Object.assign(URL, { createObjectURL, revokeObjectURL });
  requestBlob.mockResolvedValue(new Blob(['image'], { type: 'image/png' }));
});

afterEach(() => {
  jest.clearAllMocks();
});

describe('ProtectedImage', () => {
  it('render_fileId_fetchesWithTheTokenAndShowsTheObjectUrl', async () => {
    render(<ProtectedImage fileId="file/1" alt="Visuel de la chasse" />);

    const image = await screen.findByRole('img', { name: 'Visuel de la chasse' });
    expect(image.getAttribute('src')).toBe('blob:image-1');
    expect(requestBlob.mock.calls[0]?.[0]).toBe('/files/file%2F1');
  });

  it('unmount_shownImage_releasesTheObjectUrl', async () => {
    const { unmount } = render(<ProtectedImage fileId="file-1" alt="Visuel" />);
    await screen.findByRole('img');

    unmount();

    expect(revokeObjectURL).toHaveBeenCalledWith('blob:image-1');
  });

  it('render_refusedFile_showsNothing', async () => {
    requestBlob.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', title: 'Not Found' }),
    );

    render(<ProtectedImage fileId="file-1" alt="Visuel" />);

    await waitFor(() => {
      expect(requestBlob).toHaveBeenCalled();
    });
    expect(screen.queryByRole('img')).toBeNull();
  });
});
