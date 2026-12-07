import { Lesion3dAiError } from './lesion-3d-ai.client';
import { SelfSkin3dService } from './self-skin-3d.service';

const photo = { buffer: Buffer.from('jpg'), mimetype: 'image/jpeg' };
const mask = { buffer: Buffer.from('png'), mimetype: 'image/png' };

function setup(enabled = true) {
  const ai = {
    segment: jest.fn().mockResolvedValue({ method: 'sam2-prompted' }),
    reconstruct: jest.fn().mockResolvedValue({ glbBase64: 'Z2xURg==' }),
  };
  const flags = {
    assertEnabled: enabled
      ? jest.fn().mockResolvedValue(undefined)
      : jest.fn().mockRejectedValue(new Error('disabled')),
  };
  return { ai, service: new SelfSkin3dService(ai as never, flags as never) };
}

describe('SelfSkin3dService', () => {
  it('forwards clicks to the model and returns its proposal', async () => {
    const { ai, service } = setup();
    await service.segment({ photo: [photo] }, '[{"x":0.5,"y":0.5,"label":1}]');
    expect(ai.segment).toHaveBeenCalledWith(
      { bytes: photo.buffer, mimeType: 'image/jpeg' },
      { points: [{ x: 0.5, y: 0.5, label: 1 }], box: null },
    );
  });

  it('builds a model within the proxy time limit', async () => {
    const { ai, service } = setup();
    await expect(service.build({ photo: [photo], mask: [mask] })).resolves.toEqual({
      data: { glbBase64: 'Z2xURg==' },
    });
    expect(ai.reconstruct).toHaveBeenCalledWith(expect.anything(), mask.buffer, 55_000);
  });

  it('rejects missing or wrong files and malformed points without calling the AI', async () => {
    const { ai, service } = setup();
    await expect(service.segment({})).rejects.toMatchObject({ status: 400 });
    await expect(
      service.segment({ photo: [{ ...photo, mimetype: 'image/gif' }] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(service.segment({ photo: [photo] }, '{oops')).rejects.toMatchObject({
      status: 400,
    });
    await expect(service.build({ photo: [photo] })).rejects.toMatchObject({ status: 400 });
    expect(ai.segment).not.toHaveBeenCalled();
    expect(ai.reconstruct).not.toHaveBeenCalled();
  });

  it('separates an unusable photo from an AI outage', async () => {
    const { ai, service } = setup();
    ai.segment.mockRejectedValueOnce(new Lesion3dAiError('Ảnh quá mờ.', true));
    await expect(service.segment({ photo: [photo] })).rejects.toMatchObject({
      code: 'LESION_IMAGE_REJECTED',
    });
    ai.segment.mockRejectedValueOnce(new Lesion3dAiError('down', false));
    await expect(service.segment({ photo: [photo] })).rejects.toMatchObject({
      code: 'LESION_AI_UNAVAILABLE',
    });
  });

  it('does nothing when the feature is switched off', async () => {
    const { ai, service } = setup(false);
    await expect(service.segment({ photo: [photo] })).rejects.toThrow('disabled');
    expect(ai.segment).not.toHaveBeenCalled();
  });
});
