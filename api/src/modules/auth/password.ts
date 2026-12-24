import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'

// OWASP scrypt configuration N=2^15, r=8, p=3; salts are unique per password.
// Legacy hashes are accepted only for successful-login migration.
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((resolve,reject) =>
  scrypt(password, salt, 64, options, (error,key) => error ? reject(error) : resolve(key)))
export async function hashPassword(password: string): Promise<string> {
  const salt=randomBytes(16)
  const key=await derive(password,salt)
  return `scrypt:v1:${salt.toString('hex')}:${key.toString('hex')}`
}
export async function verifyPassword(password: string, stored: string): Promise<{valid:boolean;upgrade:boolean}> {
  const legacy=/^[a-f0-9]{64}$/i.test(stored)
  if(legacy){
    const old=createHash('sha256').update(password+'MES_SALT_2025').digest()
    return {valid:timingSafeEqual(old,Buffer.from(stored,'hex')),upgrade:true}
  }
  const match=/^scrypt:v1:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(stored)
  if(!match)return {valid:false,upgrade:false}
  const key=await derive(password,Buffer.from(match[1],'hex'))
  return {valid:timingSafeEqual(key,Buffer.from(match[2],'hex')),upgrade:false}
}
