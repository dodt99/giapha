import { createApp } from './app';
import { authenticateNotConfigured } from './auth';

// Đăng nhập Google được thêm ở bước 4; tạm thời mọi API cần đăng nhập đều trả 401.
export default createApp({ authenticate: authenticateNotConfigured });
