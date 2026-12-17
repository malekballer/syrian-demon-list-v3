"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-client";
import { useAuth } from "@/lib/use-auth";



const MotionLink = motion.create(Link);

const ACTIVE_TAB_SPRING = { type: "spring", stiffness: 380, damping: 30 } as const;

export default function Navbar() {
  const [showMobileNav, setShowMobileNav] = useState(false);
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const toggleMobileNav = () => setShowMobileNav((prev) => !prev);
  const closeMobileNav = () => setShowMobileNav(false);

  const isListActive = pathname.startsWith('/list') || pathname.startsWith('/level');
  const isLeaderboardActive = pathname.startsWith('/leaderboard') || pathname.startsWith('/player');
  const isRouletteActive = pathname.startsWith('/roulette');
  const isRulesActive = pathname.startsWith('/rules');
  const isQueueActive = pathname.startsWith('/queue') || pathname.startsWith('/admin');

  const login = async () => {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        scopes: 'identify email guilds.members.read',
      },
    });
  };

  const logout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.refresh();
    window.location.href = '/';
  };

  const navTabStyle = (active: boolean) =>
    ({
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      padding: "0.5rem 0.4rem 0.65rem 0.4rem",
      color: active ? "#b9a779" : "#edebe0",
      fontFamily: "'Lexend Deca', sans-serif !important",
      fontWeight: 700,
      fontSize: "1rem",
      textDecoration: "none",
      border: "none",
      borderBottom: "none",
      outline: "none",
      boxShadow: "none",
      transition: "border-color 0.15s ease, color 0.15s ease",
    }) as const;

  const drawerLinkStyle = (active: boolean) =>
    ({
      fontFamily: "'Lexend Deca', sans-serif",
      fontSize: "0.95rem",
      fontWeight: 800,
      color: active ? "#b9a779" : "#edebe0",
      textDecoration: "none",
      padding: "0.6rem 0.5rem",
      borderRadius: "8px",
      letterSpacing: "0.5px",
      transition: "all 0.2s ease",
      background: active ? "rgba(185, 167, 121, 0.15)" : "transparent",
    }) as const;

  return (
    <>
      <header className="dark">
        <Link
          href="/"
          prefetch={true}
          className="logo"
          style={{
            textDecoration: "none",
            outline: "none !important",
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
            cursor: "pointer",
            position: "relative",
            zIndex: 50,
            pointerEvents: "auto",
          }}
        >
          <img
            src="/list_icon.png"
            alt="List Logo"
            className="nav__logo"
            style={{ width: "38px", height: "38px", objectFit: "contain" }}
          />
          <h2
            style={{
              fontFamily: "'Hayyakum Allah', 'Lexend Deca', sans-serif !important",
              fontSize: "1.9rem",
              fontWeight: 400,
              margin: 0,
              color: "#ffffff",
              transform: "translateY(2px)",
              lineHeight: 1,
            }}
          >
            Syrian Demon List
          </h2>
        </Link>

        <nav className="nav desktop-nav">
          <Link href="/list" prefetch={true} className={`nav__tab ${isListActive ? 'active' : ''}`} style={navTabStyle(isListActive)}>
            <span className="type-label-lg">List</span>
            {isListActive && (
              <motion.span
                data-tab-light="" layoutId="navbar-active-tab"
                transition={ACTIVE_TAB_SPRING}
                style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "2.5px", background: "linear-gradient(90deg, #b9a779, #edebe0, #4ade80, #b9a779)", borderRadius: "2px 2px 0 0" }}
              />
            )}
          </Link>
          <Link href="/leaderboard" prefetch={true} className={`nav__tab ${isLeaderboardActive ? 'active' : ''}`} style={navTabStyle(isLeaderboardActive)}>
            <span className="type-label-lg">Leaderboard</span>
            {isLeaderboardActive && (
              <motion.span
                data-tab-light="" layoutId="navbar-active-tab"
                transition={ACTIVE_TAB_SPRING}
                style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "2.5px", background: "linear-gradient(90deg, #b9a779, #edebe0, #4ade80, #b9a779)", borderRadius: "2px 2px 0 0" }}
              />
            )}
          </Link>
          <Link href="/roulette" prefetch={true} className={`nav__tab ${isRouletteActive ? 'active' : ''}`} style={navTabStyle(isRouletteActive)}>
            <span className="type-label-lg">Roulette</span>
            {isRouletteActive && (
              <motion.span
                data-tab-light="" layoutId="navbar-active-tab"
                transition={ACTIVE_TAB_SPRING}
                style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "2.5px", background: "linear-gradient(90deg, #b9a779, #edebe0, #4ade80, #b9a779)", borderRadius: "2px 2px 0 0" }}
              />
            )}
          </Link>
          <Link href="/rules" prefetch={true} className={`nav__tab ${isRulesActive ? 'active' : ''}`} style={navTabStyle(isRulesActive)}>
            <span className="type-label-lg">Submission Rules</span>
            {isRulesActive && (
              <motion.span
                data-tab-light="" layoutId="navbar-active-tab"
                transition={ACTIVE_TAB_SPRING}
                style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "2.5px", background: "linear-gradient(90deg, #b9a779, #edebe0, #4ade80, #b9a779)", borderRadius: "2px 2px 0 0" }}
              />
            )}
          </Link>
          {(user?.permissions?.length ?? 0) > 0 && (
            <Link href="/queue" prefetch={true} className={`nav__tab ${isQueueActive ? 'active' : ''}`} style={navTabStyle(isQueueActive)}>
              <span className="type-label-lg" style={{ color: "#b9a779" }}>
                Review Queue
              </span>
              {isQueueActive && (
                <motion.span
                  data-tab-light="" layoutId="navbar-active-tab"
                  transition={ACTIVE_TAB_SPRING}
                  style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "2.5px", background: "linear-gradient(90deg, #b9a779, #edebe0, #4ade80, #b9a779)", borderRadius: "2px 2px 0 0" }}
                />
              )}
            </Link>
          )}
        </nav>

        <div className="nav__actions desktop-actions">
          <a
            className="nav__icon"
            href="https://discord.gg/pPT7QK2cyv"
            target="_blank"
            rel="noopener noreferrer"
            title="Join Discord"
          >
            <img src="/assets/discord.svg" alt="Discord Logo" />
          </a>
          {!loading && !user && (
            <Link className="nav__icon" href="/settings" aria-label="Settings" title="Settings">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
                <path d="m9.7 4.3.5-1.8h3.6l.5 1.8a2 2 0 0 0 2.9 1.2l1.6-.9 2.6 2.6-.9 1.6a2 2 0 0 0 1.2 2.9l1.8.5v3.6l-1.8.5a2 2 0 0 0-1.2 2.9l.9 1.6-2.6 2.6-1.6-.9a2 2 0 0 0-2.9 1.2l-.5 1.8h-3.6l-.5-1.8a2 2 0 0 0-2.9-1.2l-1.6.9-2.6-2.6.9-1.6a2 2 0 0 0-1.2-2.9L.5 15.8v-3.6l1.8-.5a2 2 0 0 0 1.2-2.9l-.9-1.6 2.6-2.6 1.6.9a2 2 0 0 0 2.9-1.2Z" transform="translate(1 1) scale(.9167)" />
              </svg>
            </Link>
          )}

          {!loading && !user ? (
            <motion.button
              className="nav__cta syrian-cta type-label-lg"
              onClick={login}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
            >
              Login with Discord
            </motion.button>
          ) : user ? (
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <motion.button
                onClick={() => router.push('/account')}
                title={`Account Settings (${user.username})`}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                style={{
                  width: "2.2rem",
                  height: "2.2rem",
                  borderRadius: "50%",
                  padding: 0,
                  border: "2px solid #b9a779",
                  background: "transparent",
                  cursor: "pointer",
                  overflow: "hidden",
                  flexShrink: 0,
                  transition: "box-shadow 0.2s ease, border-color 0.2s ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = "0 0 12px rgba(185, 167, 121, 0.6)";
                  e.currentTarget.style.borderColor = "#d4c08a";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.borderColor = "#b9a779";
                }}
              >
                <img
                  src={user.avatarUrl || '/list_icon.png'}
                  alt={user.username}
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: "50%",
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              </motion.button>
              <MotionLink
                href="/submit"
                prefetch={true}
                className="nav__cta syrian-cta type-label-lg"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
              >
                Submit Record
              </MotionLink>
              <motion.button className="nav__icon" title="Logout" onClick={logout} whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }}>
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ color: "inherit", opacity: 0.85 }}
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
              </motion.button>
            </div>
          ) : null}
        </div>

        <button
          className="mobile-hamburger-btn"
          onClick={toggleMobileNav}
          title="Menu"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "transparent",
            border: "none",
            cursor: "pointer",
            padding: "0.4rem",
            borderRadius: "8px",
          }}
        >
          {!showMobileNav ? (
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#edebe0"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          ) : (
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#b9a779"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          )}
        </button>
      </header>

      <AnimatePresence>
      {showMobileNav && (
        <>
          <motion.div
            className="mobile-drawer-overlay"
            onClick={closeMobileNav}
            onTouchMove={(e) => e.preventDefault()}
            onWheel={(e) => e.preventDefault()}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            style={{
              display: "block",
              position: "fixed",
              inset: 0,
              background: "rgba(0, 0, 0, 0.75)",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
              zIndex: 999998,
              touchAction: "none",
              pointerEvents: "auto",
            }}
          />
          <motion.div
            className="mobile-drawer open"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            style={{
              display: "flex",
              flexDirection: "column",
              position: "fixed",
              top: 0,
              right: 0,
              width: "290px",
              height: "100vh",
              background: "#001917",
              borderLeft: "1px solid rgba(185, 167, 121, 0.3)",
              padding: "1.5rem",
              paddingBottom: "2.5rem",
              boxSizing: "border-box",
              zIndex: 999999,
              boxShadow: "-10px 0 35px rgba(0, 0, 0, 0.8)",
            }}
          >
            <div className="drawer-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: "1.25rem", borderBottom: "1px solid rgba(185, 167, 121, 0.2)" }}>
              <Link
                href="/"
                prefetch={true}
                onClick={closeMobileNav}
                style={{ display: "flex", alignItems: "center", gap: "0.6rem", textDecoration: "none", cursor: "pointer" }}
              >
                <img src="/list_icon.png" alt="" style={{ width: "28px", height: "28px", objectFit: "contain" }} />
                <span style={{ fontFamily: "'Lexend Deca', sans-serif", fontSize: "1.1rem", fontWeight: 400, color: "#ffffff" }}>
                  Syrian Demon List
                </span>
              </Link>
              <button
                className="drawer-close-btn"
                onClick={closeMobileNav}
                style={{ background: "none", border: "none", color: "#b9a779", fontSize: "1.25rem", cursor: "pointer", padding: "0.25rem", fontWeight: 800 }}
              >
                ✕
              </button>
            </div>

            <div className="drawer-links" style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginTop: "1.5rem" }}>
              <Link href="/list" prefetch={true} onClick={closeMobileNav} className="drawer-link" style={drawerLinkStyle(isListActive)}>
                DEMON LIST
              </Link>
              <Link href="/leaderboard" prefetch={true} onClick={closeMobileNav} className="drawer-link" style={drawerLinkStyle(isLeaderboardActive)}>
                LEADERBOARD
              </Link>
              <Link href="/roulette" prefetch={true} onClick={closeMobileNav} className="drawer-link" style={drawerLinkStyle(isRouletteActive)}>
                ROULETTE
              </Link>
              <Link href="/rules" prefetch={true} onClick={closeMobileNav} className="drawer-link" style={drawerLinkStyle(isRulesActive)}>
                SUBMISSION RULES
              </Link>
              {(user?.permissions?.length ?? 0) > 0 && (
                <Link href="/queue" prefetch={true} onClick={closeMobileNav} className="drawer-link" style={drawerLinkStyle(isQueueActive)}>
                  REVIEW QUEUE
                </Link>
              )}
            </div>

            <div className="drawer-divider" style={{ width: "100%", height: "1px", background: "rgba(185, 167, 121, 0.2)", margin: "1.5rem 0" }} />

            <div className="drawer-actions" style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginTop: "auto" }}>
              {!loading && !user && (
                <Link href="/settings" onClick={closeMobileNav} className="drawer-link" style={drawerLinkStyle(pathname === '/settings')}>Settings</Link>
              )}
              {!loading && !user ? (
                <button
                  className="syrian-cta drawer-btn"
                  onClick={login}
                  style={{
                    width: "100%",
                    padding: "0.75rem",
                    borderRadius: "10px",
                    fontFamily: "'Lexend Deca', sans-serif",
                    fontSize: "0.88rem",
                    fontWeight: 800,
                    cursor: "pointer",
                    textAlign: "center",
                    background: "#b9a779",
                    color: "#002623",
                    border: "none",
                  }}
                >
                  Login with Discord
                </button>
              ) : user ? (
                <>
                  <Link
                    href="/account"
                    prefetch={true}
                    onClick={closeMobileNav}
                    className="drawer-link"
                    style={drawerLinkStyle(pathname.startsWith('/account'))}
                  >
                    ACCOUNT SETTINGS
                  </Link>
                  <Link
                    href="/submit"
                    prefetch={true}
                    onClick={closeMobileNav}
                    className="syrian-cta drawer-btn"
                    style={{
                      width: "100%",
                      padding: "0.75rem",
                      borderRadius: "10px",
                      fontFamily: "'Lexend Deca', sans-serif",
                      fontSize: "0.88rem",
                      fontWeight: 800,
                      cursor: "pointer",
                      textAlign: "center",
                      background: "#b9a779",
                      color: "#002623",
                      border: "none",
                      textDecoration: "none",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    Submit Record
                  </Link>
                  <button
                    onClick={logout}
                    className="drawer-outline-btn"
                    style={{
                      width: "100%",
                      padding: "0.7rem",
                      borderRadius: "10px",
                      background: "rgba(255, 255, 255, 0.06)",
                      border: "1px solid rgba(239, 68, 68, 0.4)",
                      color: "#ef4444",
                      fontFamily: "'Lexend Deca', sans-serif",
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      textAlign: "center",
                    }}
                  >
                    Logout
                  </button>
                </>
              ) : null}

              <a
                href="https://discord.gg/pPT7QK2cyv"
                target="_blank"
                rel="noopener noreferrer"
                className="drawer-discord-link"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                  color: "#edebe0",
                  opacity: 0.7,
                  textDecoration: "none",
                  fontFamily: "'Lexend Deca', sans-serif",
                  fontSize: "0.8rem",
                  marginTop: "0.5rem",
                  transition: "opacity 0.2s",
                }}
              >
                <img src="/assets/discord.svg" alt="" style={{ width: "18px", height: "18px" }} />
                <span>Join Discord Server</span>
              </a>
            </div>
          </motion.div>
        </>
      )}
      </AnimatePresence>
    </>
  );
}
