// Chỉ kiểm tra chính sách mật khẩu; không cần thư viện băm native.
jest.mock('argon2', () => ({}));

import { PasswordService } from './password.service';
import { ValidationAppError } from '../../core/errors/app-error';

describe('PasswordService.assertAcceptablePassword', () => {
  const service = new PasswordService({ get: () => ({ passwordPepper: 'x' }) } as never);

  // Hồi quy: trước đây ném Error thường nên staff-invitation / password-reset trả 500.
  it('mật khẩu ngắn → ValidationAppError (400) có lỗi theo field password bằng tiếng Việt', () => {
    let thrown: unknown;
    try {
      service.assertAcceptablePassword('short');
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(ValidationAppError);
    expect(thrown).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ field: 'password', code: 'WEAK_PASSWORD', message: 'Mật khẩu phải có ít nhất 12 ký tự.' }],
    });
    expect((thrown as ValidationAppError).getStatus()).toBe(400);
  });

  it('mật khẩu nằm trong danh sách dễ đoán → 400', () => {
    expect(() => service.assertAcceptablePassword('password1234')).toThrow(ValidationAppError);
  });

  it('mật khẩu hợp lệ không ném lỗi', () => {
    expect(() => service.assertAcceptablePassword('một-mật-khẩu-đủ-dài-123')).not.toThrow();
  });
});
