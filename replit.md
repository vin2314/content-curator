# StarLegion: Epoch of Schism

## Overview

This is a promotional website AND playable browser-based RTS game for "StarLegion: Epoch of Schism," a sci-fi real-time strategy game concept. The site showcases the game's universe, factions, units, campaign story, and multiplayer features through a landing page, and includes a fully playable 3D RTS game built with Three.js (WebGL).

The game features three factions (Solar Federation, Chaos Corporation, Cult of Architects), base building, resource gathering, unit production, combat, and an AI opponent — inspired by Ancient Wars: Sparta but set in a sci-fi universe.

### 3D Game Engine
- **Rendering**: Three.js WebGL with PerspectiveCamera, shadow mapping, and fog
- **3D Models**: Procedural geometries (cylinders, boxes, cones, spheres) with faction-colored materials
- **Camera**: RTS-style perspective camera with pan (WASD/edge scroll/middle-click), zoom (scroll wheel), and rotation (Q/E)
- **Mouse Picking**: Raycasting against ground plane for unit selection, movement commands, and building placement
- **Entity System**: Mesh groups tracked by entity ID with automatic creation/disposal lifecycle
- **Visual Effects**: Selection rings (torus), HP bars (billboarded planes), attack lines (pooled), build preview (wireframe box), crystal/orb resource nodes, starfield particles
- **Minimap**: 2D canvas overlay rendered on top of 3D scene

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight client-side router)
- **State/Data Fetching**: TanStack React Query for server state management
- **Styling**: Tailwind CSS with CSS variables for theming (dark mode sci-fi theme by default)
- **UI Components**: shadcn/ui component library (new-york style) built on Radix UI primitives
- **Animations**: Framer Motion for page animations and transitions
- **Build Tool**: Vite with React plugin
- **Path Aliases**: `@/` maps to `client/src/`, `@shared/` maps to `shared/`

### Backend
- **Runtime**: Node.js with TypeScript (tsx for development)
- **Framework**: Express 5
- **API Pattern**: RESTful API with `/api` prefix for all routes
- **Development**: Vite dev server integrated as middleware for HMR during development
- **Production**: Static files served from `dist/public`, server bundled with esbuild to `dist/index.cjs`

### Data Layer
- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema**: Defined in `shared/schema.ts` (shared between client and server)
- **Validation**: Zod schemas generated from Drizzle schemas via `drizzle-zod`
- **Storage Pattern**: Interface-based storage (`IStorage`) with in-memory implementation (`MemStorage`) as default. Can be swapped to a database-backed implementation.
- **Database Migrations**: Managed via `drizzle-kit push` command
- **Current Schema**: Simple `users` table with `id` (UUID), `username`, and `password` fields

### Build System
- **Client Build**: Vite bundles React app to `dist/public`
- **Server Build**: esbuild bundles server to `dist/index.cjs` with selective dependency bundling (allowlist pattern to reduce cold start times)
- **Scripts**: `dev` for development, `build` for production, `db:push` for database schema sync

### Project Structure
```
client/           → React frontend
  src/
    components/ui/  → shadcn/ui component library
    pages/          → Page components (home, game, not-found)
    game/           → RTS game engine (types, factions, engine, renderer)
    hooks/          → Custom React hooks
    lib/            → Utilities (query client, cn helper)
server/           → Express backend
  index.ts          → Server entry point
  routes.ts         → API route registration
  storage.ts        → Data access layer
  static.ts         → Production static file serving
  vite.ts           → Development Vite middleware
shared/           → Shared code between client and server
  schema.ts         → Drizzle database schema + Zod types
script/           → Build scripts
attached_assets/  → Reference/design documents
```

## External Dependencies

### Database
- **PostgreSQL**: Required for production use. Connection via `DATABASE_URL` environment variable. Currently the storage layer uses an in-memory implementation, but the Drizzle schema is configured for PostgreSQL.

### Key NPM Packages
- **Radix UI**: Full suite of accessible, unstyled UI primitives (dialog, dropdown, tabs, tooltip, etc.)
- **TanStack React Query**: Server state management and data fetching
- **Framer Motion**: Animation library used on the home page
- **Drizzle ORM + drizzle-zod**: Type-safe database ORM with Zod schema generation
- **connect-pg-simple**: PostgreSQL session store for Express sessions (available but not yet wired up)
- **Embla Carousel**: Carousel component for the UI

### Replit-Specific
- `@replit/vite-plugin-runtime-error-modal`: Runtime error overlay in development
- `@replit/vite-plugin-cartographer`: Replit development tooling
- `@replit/vite-plugin-dev-banner`: Development environment banner

### Fonts
- **Oxanium**: Primary sans-serif font (sci-fi themed)
- **JetBrains Mono**: Monospace font
- Loaded via Google Fonts CDN