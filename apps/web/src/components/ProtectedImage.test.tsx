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

  it('render_whileLoading_showsABusyPlaceholderWithoutImage', () => {
    requestBlob.mockReturnValue(
      new Promise<Blob>(() => {
        // never settles
      }),
    );

    const { container } = render(<ProtectedImage fileId="file-1" alt="Visuel" className="h-40" />);

    const placeholder = container.querySelector('[aria-busy="true"]');
    expect(placeholder?.className).toContain('h-40');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('render_refusedFile_showsUnavailableMessage', async () => {
    requestBlob.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', title: 'Not Found' }),
    );

    render(<ProtectedImage fileId="file-1" alt="Visuel" />);

    const message = await screen.findByRole('img', { name: 'Visuel : image indisponible' });
    expect(message.textContent).toBe('Image indisponible');
    await waitFor(() => {
      expect(requestBlob).toHaveBeenCalled();
    });
  });

  it('rerender_sameFile_fetchesOnce', async () => {
    const { rerender } = render(<ProtectedImage fileId="file-1" alt="Visuel" />);
    await screen.findByRole('img');

    rerender(<ProtectedImage fileId="file-1" alt="Visuel" className="h-40" />);

    expect(requestBlob).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });

  it('rerender_otherFile_releasesTheOldUrlAndFetchesTheNewOne', async () => {
    createObjectURL.mockReturnValueOnce('blob:image-1').mockReturnValueOnce('blob:image-2');
    const { rerender } = render(<ProtectedImage fileId="file-1" alt="Visuel" />);
    await screen.findByRole('img');

    rerender(<ProtectedImage fileId="file-2" alt="Visuel" />);

    await waitFor(() => {
      expect(screen.getByRole('img').getAttribute('src')).toBe('blob:image-2');
    });
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:image-1');
    expect(requestBlob).toHaveBeenCalledTimes(2);
  });
});

describe('ProtectedImage released early', () => {
  it('unmount_whileTheDownloadEnds_createsNoObjectUrl', async () => {
    // The download is already resolved: its continuation runs only after the synchronous unmount.
    const { unmount } = render(<ProtectedImage fileId="file-1" alt="Visuel" />);

    unmount();
    await Promise.resolve();
    await Promise.resolve();

    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('render_refusedFileWithFallback_showsTheFallbackInstead', async () => {
    requestBlob.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', title: 'Not Found' }),
    );

    render(<ProtectedImage fileId="file-1" alt="Visuel" fallback={<span>EX</span>} />);

    expect(await screen.findByText('EX')).toBeTruthy();
    expect(screen.queryByText('Image indisponible')).toBeNull();
  });
});
