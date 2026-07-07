import type { NextAuthOptions } from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'MES Login',
      credentials: {
        username: { label: '아이디', type: 'text' },
        password: { label: '비밀번호', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) return null

        try {
          const res = await fetch(`${API_URL}/api/auth/login`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({
              username: credentials.username,
              password: credentials.password,
            }),
          })

          if (!res.ok) return null

          const body = await res.json()
          const data = body.data ?? body  // ApiResponse 래퍼 대응

          return {
            id:          data.user.id,
            name:        data.user.name,
            email:       data.user.email,
            image:       null,
            username:    data.user.username,
            roleCode:    data.user.role.code,
            roleName:    data.user.role.name,
            permissions: data.user.role.permissions,
            department:  data.user.department,
            accessToken: data.token,
          }
        } catch {
          return null
        }
      },
    }),
  ],

  session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId      = (user as any).id
        token.username    = (user as any).username
        token.roleCode    = (user as any).roleCode
        token.roleName    = (user as any).roleName
        token.permissions = (user as any).permissions
        token.department  = (user as any).department
        token.accessToken = (user as any).accessToken
      }
      return token
    },
    async session({ session, token }) {
      session.user = {
        ...session.user,
        id:          token.userId      as string,
        username:    token.username    as string,
        roleCode:    token.roleCode    as string,
        roleName:    token.roleName    as string,
        permissions: token.permissions as string[],
        department:  token.department  as string | undefined,
        accessToken: token.accessToken as string,
      } as any
      return session
    },
  },

  pages: {
    signIn: '/login',
    error:  '/login',
  },

  secret: process.env.NEXTAUTH_SECRET ?? 'MES_NEXTAUTH_SECRET_CHANGE_IN_PROD',
}
