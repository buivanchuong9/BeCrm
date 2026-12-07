import { labActions, visitStatusAfterLabChange } from './lab-rules';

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

describe('lab actions', () => {
  it('follow the test status', () => {
    expect(labActions('awaiting_sample', true)).toEqual(['collect']);
    expect(labActions('awaiting_result', true)).toEqual(['record_result', 'reject']);
    expect(labActions('resulted', true)).toEqual(['amend_result']);
  });

  it('are empty for someone who may only read', () => {
    expect(labActions('awaiting_result', false)).toEqual([]);
  });
});
