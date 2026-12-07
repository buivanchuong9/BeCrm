import { labOrderActions, orderStatusFromTests, visitStatusAfterLabChange } from './lab-rules';

describe('visit status after a lab change', () => {
  it('waits for the last sample before moving on', () => {
    expect(
      visitStatusAfterLabChange('awaiting_sample', ['awaiting_result', 'awaiting_sample']),
    ).toBe('awaiting_sample');
    expect(
      visitStatusAfterLabChange('awaiting_sample', ['awaiting_result', 'awaiting_result']),
    ).toBe('awaiting_results');
  });

  it('goes back to sampling when a sample is rejected', () => {
    expect(visitStatusAfterLabChange('awaiting_results', ['resulted', 'awaiting_sample'])).toBe(
      'awaiting_sample',
    );
  });

  it('is ready only when every test has a result', () => {
    expect(visitStatusAfterLabChange('awaiting_results', ['resulted', 'awaiting_result'])).toBe(
      'awaiting_results',
    );
    expect(visitStatusAfterLabChange('awaiting_results', ['resulted', 'resulted'])).toBe(
      'results_ready',
    );
  });

  it('leaves visits that are not waiting on the lab alone', () => {
    expect(visitStatusAfterLabChange('closed', ['resulted'])).toBe('closed');
    expect(visitStatusAfterLabChange('in_exam', ['awaiting_sample'])).toBe('in_exam');
  });
});

describe('lab order', () => {
  it('offers one step per status, and none to a reader', () => {
    expect(labOrderActions('pending', true)).toEqual(['receive']);
    expect(labOrderActions('received', true)).toEqual(['start_processing']);
    expect(labOrderActions('processing', true)).toEqual(['return_results']);
    expect(labOrderActions('completed', true)).toEqual([]);
    expect(labOrderActions('pending', false)).toEqual([]);
  });

  it('follows its tests when they change through the visit', () => {
    expect(orderStatusFromTests('pending', ['awaiting_result'])).toBe('received');
    expect(orderStatusFromTests('processing', ['awaiting_result'])).toBe('processing');
    expect(orderStatusFromTests('processing', ['awaiting_sample', 'awaiting_result'])).toBe(
      'pending',
    );
    expect(orderStatusFromTests('received', ['resulted', 'resulted'])).toBe('completed');
    expect(orderStatusFromTests('completed', ['awaiting_sample'])).toBe('completed');
  });
});
