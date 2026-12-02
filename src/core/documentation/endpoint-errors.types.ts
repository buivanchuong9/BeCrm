export interface EndpointErrorEntry {
  status: number;
  code: string;
  /** Thông điệp tiếng Việt lấy từ câu lệnh ném lỗi thật (nếu là chuỗi cố định). */
  message?: string;
  /** Ví dụ lỗi theo field: { tênField: lýDo }. */
  fields?: Record<string, string>;
  /** Nguồn gốc lỗi: nghiệp vụ (service), guard, pipe tham số, DTO validation, hay toàn cục. */
  source: 'service' | 'guard' | 'pipe' | 'dto' | 'global';
}

export interface EndpointErrorDoc {
  /** Module nghiệp vụ chứa controller. */
  module?: string;
  method: string;
  path: string;
  errors: EndpointErrorEntry[];
}
