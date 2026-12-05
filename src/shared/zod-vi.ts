import { z } from 'zod';

// Thông báo lỗi kiểm tra dữ liệu bằng tiếng Việt (cho cả client và Worker).
z.config(z.locales.vi());
