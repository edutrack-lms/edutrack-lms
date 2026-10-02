import jwt from 'jsonwebtoken';

const SECRET = process.env.JWT_SECRET; // ADAPT: tên env var thật của backend

function requireSecret() {
  if (!SECRET) {
    throw new Error(
      'JWT_SECRET chưa được set trong môi trường test — cần trùng secret backend dùng để sign token, ' +
        'hoặc điều chỉnh helper này nếu backend không dùng cùng secret cho test.'
    );
  }
}

export function signExpiredAccessToken(payload) {
  requireSecret();
  // expiresIn âm => token coi như đã hết hạn ngay khi tạo
  return jwt.sign({ ...payload, type: 'access' }, SECRET, { expiresIn: -10 });
}

export function tamperToken(token) {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Token không đúng định dạng JWT (header.payload.signature)');
  }
  const sig = parts[2];
  const lastChar = sig.slice(-1);
  const flipped = lastChar === 'a' ? 'b' : 'a';
  parts[2] = sig.slice(0, -1) + flipped;
  return parts.join('.');
}
