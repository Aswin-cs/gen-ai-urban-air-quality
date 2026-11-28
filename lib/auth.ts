import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import connectToDatabase from "./mongodb";
import User from "@/models/User";
import { validateProductionEnv } from "./env";
import { logger } from "./logger";

validateProductionEnv();

interface SessionUserWithMeta {
  id?: string;
  role?: unknown;
  onboardingCompleted?: boolean;
  inDb?: boolean;
}

async function syncGoogleUserProfile(
  email: string,
  providerAccountId: string | undefined,
  image: string | null | undefined
): Promise<void> {
  if (!process.env.MONGODB_URI) return;
  await connectToDatabase();
  const existingUser = await User.findOne({ email });
  if (!existingUser) return;

  let modified = false;
  if (!existingUser.googleId && providerAccountId) {
    existingUser.googleId = providerAccountId;
    modified = true;
  }
  if (image && !existingUser.image) {
    existingUser.image = image;
    modified = true;
  }
  if (modified) {
    await existingUser.save();
  }
}

async function hydrateTokenFromDb(token: {
  email?: string | null;
  inDb?: unknown;
  onboardingCompleted?: unknown;
  role?: unknown;
}): Promise<void> {
  if (!token.email || !process.env.MONGODB_URI) return;
  try {
    await connectToDatabase();
    const dbUser = await User.findOne({ email: token.email })
      .select("onboardingCompleted role")
      .lean();
    if (dbUser) {
      token.inDb = true;
      token.onboardingCompleted = !!dbUser.onboardingCompleted;
      token.role = dbUser.role || "user";
    } else {
      token.inDb = false;
      token.onboardingCompleted = false;
    }
  } catch (err) {
    logger.error("Error fetching user in jwt callback:", err);
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider !== "google") return true;
      if (!user.email) return false;
      try {
        await syncGoogleUserProfile(user.email, account.providerAccountId, user.image);
        return true;
      } catch (error) {
        logger.error("Error during Google OAuth sign in:", error);
        return true;
      }
    },
    async session({ session, token }) {
      if (session.user) {
        const metaUser = session.user as SessionUserWithMeta;
        if (token.sub) metaUser.id = token.sub;
        if (token.role) metaUser.role = token.role;
        metaUser.onboardingCompleted = !!token.onboardingCompleted;
        metaUser.inDb = !!token.inDb;
      }
      return session;
    },
    async jwt({ token, user, account }) {
      if (account && user) {
        token.sub = user.id;
      }
      await hydrateTokenFromDb(token);
      return token;
    },
  },
  pages: {
    signIn: "/",
  },
  session: {
    strategy: "jwt",
  },
  secret:
    process.env.NEXTAUTH_SECRET ||
    (process.env.NODE_ENV !== "production" ? "vayupulse-dev-only-nextauth-secret" : undefined),
};
