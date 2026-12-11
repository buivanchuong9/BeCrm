import { cleanTranscript } from './transcript-cleanup';

/**
 * Synthetic corpus, written by hand for these tests: no patient speech. Each entry is
 * [what the engine heard, the reference a careful typist would keep]. Where the
 * reference equals the input, touching it would risk the meaning.
 */
const CORPUS: Record<string, Array<[string, string]>> = {
  hesitation: [
    ['Ờm... bệnh nhân bị ngứa khoảng ba ngày.', 'Bệnh nhân bị ngứa khoảng ba ngày.'],
    ['À, vùng tổn thương nằm ở cánh tay trái.', 'Vùng tổn thương nằm ở cánh tay trái.'],
    ['Bệnh nhân ừm bị nổi mẩn đỏ ở lưng.', 'Bệnh nhân bị nổi mẩn đỏ ở lưng.'],
    ['Ờ, cho bệnh nhân tái khám sau một tuần.', 'Cho bệnh nhân tái khám sau một tuần.'],
    ['Da khô, ờ, bong vảy nhẹ ở khuỷu tay.', 'Da khô, bong vảy nhẹ ở khuỷu tay.'],
    ['Chị ơi, ờm, em gửi kết quả xét nghiệm rồi ạ.', 'Chị ơi, em gửi kết quả xét nghiệm rồi ạ.'],
    ['Mụn mủ tập trung ở trán, ừm.', 'Mụn mủ tập trung ở trán.'],
    ['Đã dặn dò. Ừm, hẹn tái khám thứ sáu.', 'Đã dặn dò. Hẹn tái khám thứ sáu.'],
  ],
  // Word for word what Qwen3-ASR-1.7B returned for synthetic speech: lower case and,
  // sometimes, no punctuation at all.
  recordedEngineOutput: [
    ['bệnh nhân không ờm không bị sốt', 'bệnh nhân không bị sốt'],
    [
      'không, ý tôi là bên trái, không phải bên phải.',
      'không, ý tôi là bên trái, không phải bên phải.',
    ],
    [
      'bôi clober ta số ngày hai lần trong mười ngày.',
      'bôi clober ta số ngày hai lần trong mười ngày.',
    ],
  ],
  repetition: [
    ['Bệnh nhân không... không bị sốt.', 'Bệnh nhân không bị sốt.'],
    ['Bệnh nhân không ờm không bị sốt.', 'Bệnh nhân không bị sốt.'],
    ['Bệnh nhân bị, bệnh nhân bị ngứa nhiều về đêm.', 'Bệnh nhân bị ngứa nhiều về đêm.'],
    ['Vết thương ở cẳng... cẳng chân đã khô.', 'Vết thương ở cẳng chân đã khô.'],
  ],
  meaningfulParticle: [
    ['Bệnh nhân hết sốt rồi à?', 'Bệnh nhân hết sốt rồi à?'],
    ['Thế à, để tôi xem lại hồ sơ.', 'Thế à, để tôi xem lại hồ sơ.'],
    ['Ừ, bác sĩ cứ cho dùng tiếp.', 'Ừ, bác sĩ cứ cho dùng tiếp.'],
    ['Ờ, đúng.', 'Ờ, đúng.'],
    ['Ừm.', 'Ừm.'],
    ['Tổn thương kiểu như mụn nước.', 'Tổn thương kiểu như mụn nước.'],
    ['Nói chung là đỡ nhưng chưa hết.', 'Nói chung là đỡ nhưng chưa hết.'],
  ],
  negationAndSide: [
    [
      'Không, ý tôi là bên trái, không phải bên phải.',
      'Không, ý tôi là bên trái, không phải bên phải.',
    ],
    ['Không, không đau.', 'Không, không đau.'],
    ['Có thể là nấm, chưa chắc chắn.', 'Có thể là nấm, chưa chắc chắn.'],
    ['Tay trái ờm tay phải đều có tổn thương.', 'Tay trái ờm tay phải đều có tổn thương.'],
  ],
  numbersAndDoses: [
    ['Ngứa ba ngày, à, bốn ngày.', 'Ngứa ba ngày, à, bốn ngày.'],
    ['Ngứa ba ngày, ờm, bốn ngày.', 'Ngứa ba ngày, ờm, bốn ngày.'],
    ['Uống hai... hai viên mỗi ngày.', 'Uống hai... hai viên mỗi ngày.'],
    [
      'Cetirizine 10 mg, ngày 1 viên, trong 5 ngày.',
      'Cetirizine 10 mg, ngày 1 viên, trong 5 ngày.',
    ],
    ['Tổn thương đường kính 2,5 cm.', 'Tổn thương đường kính 2,5 cm.'],
    ['Sẩn kích thước 5 um.', 'Sẩn kích thước 5 um.'],
    ['Bôi Clobetasol 0.05% ngày hai lần.', 'Bôi Clobetasol 0.05% ngày hai lần.'],
  ],
  reduplication: [
    ['Vết đỏ lan dần dần từ từ.', 'Vết đỏ lan dần dần từ từ.'],
    ['Ngày ngày bôi kem dưỡng ẩm.', 'Ngày ngày bôi kem dưỡng ẩm.'],
    ['Đỡ từng chút từng chút.', 'Đỡ từng chút từng chút.'],
  ],
};

describe('cleanTranscript', () => {
  for (const [category, cases] of Object.entries(CORPUS)) {
    it.each(cases)(`${category}: %s`, (raw, expected) => {
      expect(cleanTranscript(raw).cleanedTranscript).toBe(expected);
    });
  }

  it('only ever deletes: every word kept was said, in order', () => {
    const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    for (const [raw] of Object.values(CORPUS).flat()) {
      const said = words(raw);
      let from = 0;
      for (const word of words(cleanTranscript(raw).cleanedTranscript)) {
        const at = said.indexOf(word, from);
        expect(at).toBeGreaterThanOrEqual(0);
        from = at + 1;
      }
    }
  });

  it('keeps the original and says exactly what was removed', () => {
    const result = cleanTranscript('Ờm... bệnh nhân không... không bị sốt.');
    expect(result.rawTranscript).toBe('Ờm... bệnh nhân không... không bị sốt.');
    expect(result.edits.map((e) => [e.kind, e.removed])).toEqual([
      ['hesitation', 'Ờm...'],
      ['repetition', 'không...'],
    ]);
    for (const edit of result.edits) {
      expect(result.rawTranscript.slice(edit.start, edit.end).trimEnd()).toBe(edit.removed);
    }
  });

  it('asks for a check when the speaker seems to correct themselves', () => {
    for (const text of ['Tay phải, à nhầm, tay trái.', 'Ngứa ba ngày, ờm, bốn ngày.']) {
      expect(cleanTranscript(text).warnings).toEqual(['possible_self_correction']);
    }
    expect(cleanTranscript('Bệnh nhân không phải nhập viện.').warnings).toEqual([]);
  });

  it('handles decomposed Vietnamese and empty input', () => {
    expect(cleanTranscript('Ờm, da khô.'.normalize('NFD')).cleanedTranscript).toBe('Da khô.');
    expect(cleanTranscript('   ').cleanedTranscript).toBe('');
  });
});
