import { useState } from "react";
import { motion } from "framer-motion";
import { Link } from "wouter";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { asset } from "@/lib/asset";
import {
  Shield,
  Sword,
  Skull,
  Sparkles,
  Zap,
  Target,
  Users,
  Trophy,
  Map,
  ChevronRight,
  Play,
  Star,
  Crosshair,
  Layers,
  Globe,
  Rocket,
  Eye,
  Gem,
  Cpu,
  Hexagon,
} from "lucide-react";

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, ease: "easeOut" },
};

const stagger = {
  animate: { transition: { staggerChildren: 0.1 } },
};

function HeroSection() {
  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden" data-testid="section-hero">
      <div className="absolute inset-0">
        <img
          src={asset("images/hero-battle.png")}
          alt="Epic space battle"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background/80 via-background/50 to-background" />
        <div className="absolute inset-0 bg-gradient-to-r from-background/60 via-transparent to-background/60" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-6 text-center">
        <motion.div {...fadeUp}>
          <Badge variant="outline" className="mb-6 px-4 py-1.5 text-sm backdrop-blur-sm bg-background/20 border-primary/40">
            <Star className="w-3.5 h-3.5 mr-1.5 text-primary" />
            Sci-Fi RTS
          </Badge>
        </motion.div>

        <motion.h1
          className="text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-bold tracking-tight mb-4 leading-none"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1 }}
        >
          <span className="text-foreground" data-testid="text-hero-star">STAR</span>
          <span className="text-primary" data-testid="text-hero-legion">LEGION</span>
        </motion.h1>

        <motion.p
          className="text-xl sm:text-2xl md:text-3xl font-light text-muted-foreground tracking-widest uppercase mb-8"
          data-testid="text-hero-subtitle"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.25 }}
        >
          Epoch of Schism
        </motion.p>

        <motion.p
          className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.4 }}
        >
          The Galactic Empire has fallen. Ancient artifacts of the Architects
          have shattered civilization. Choose your faction. Command your fleet.
          Decide the fate of the galaxy.
        </motion.p>

        <motion.div
          className="flex flex-wrap items-center justify-center gap-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.55 }}
        >
          <Link href="/play">
            <Button size="lg" data-testid="button-play-game">
              <Play className="w-4 h-4 mr-2" />
              Play Now
            </Button>
          </Link>
          <Button size="lg" variant="outline" className="backdrop-blur-sm bg-background/10" data-testid="button-explore">
            <Eye className="w-4 h-4 mr-2" />
            Explore the Universe
          </Button>
        </motion.div>
      </div>

      <motion.div
        className="absolute bottom-8 left-1/2 -translate-x-1/2"
        animate={{ y: [0, 8, 0] }}
        transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
      >
        <ChevronRight className="w-6 h-6 text-muted-foreground rotate-90" />
      </motion.div>
    </section>
  );
}

const factions = [
  {
    id: "federation",
    name: "Solar Federation",
    subtitle: "Honor. Discipline. Power.",
    philosophy: "Former military of the Empire. Honor, discipline, and the might of heavy machinery define them.",
    image: asset("images/faction-federation.png"),
    color: "text-blue-400",
    bgAccent: "from-blue-500/20 to-blue-900/5",
    borderAccent: "border-blue-500/30",
    icon: Shield,
    units: [
      { name: "Exo-Soldiers", desc: "Elite infantry in powered exoskeletons with plasma rifles", icon: Users },
      { name: "Graviton Tanks", desc: "Heavy anti-gravity battle tanks with devastating cannons", icon: Target },
      { name: "Engineer Drones", desc: "Autonomous repair and construction drone swarms", icon: Cpu },
    ],
    ability: "Reinforce Armor — Boost all allied unit armor in an area. Fastest builders in the galaxy.",
  },
  {
    id: "chaos",
    name: "Chaos Corporation",
    subtitle: "Profit. Power. No Rules.",
    philosophy: "Mercenaries and corporate warlords wielding cyber-implants and cosmic beasts. They use biological weapons and hired guns.",
    image: asset("images/faction-chaos.png"),
    color: "text-red-400",
    bgAccent: "from-red-500/20 to-red-900/5",
    borderAccent: "border-red-500/30",
    icon: Skull,
    units: [
      { name: "Cyber-Beasts", desc: "Massive lizards augmented with mounted artillery", icon: Sword },
      { name: "Shadow Operatives", desc: "Stealth mercenaries with cloaking technology", icon: Eye },
      { name: "Freelancers", desc: "Diverse hired soldiers with adaptive weapon loadouts", icon: Crosshair },
    ],
    ability: "Buy Loyalty — Recruit neutral creatures on the map. Earn resources from every kill.",
  },
  {
    id: "cult",
    name: "Cult of the Architects",
    subtitle: "Knowledge. Transcendence. Eternity.",
    philosophy: "Mystics and scientists worshipping the ancient race. They wield nanotechnology and black hole energy.",
    image: asset("images/faction-cult.png"),
    color: "text-purple-400",
    bgAccent: "from-purple-500/20 to-purple-900/5",
    borderAccent: "border-purple-500/30",
    icon: Sparkles,
    units: [
      { name: "Levitating Priests", desc: "Psionic casters who bend reality and matter", icon: Hexagon },
      { name: "Plasma Golems", desc: "Constructs of pure plasma energy, nearly indestructible", icon: Zap },
      { name: "Warp Strikers", desc: "Teleporting warriors who phase through defenses", icon: Rocket },
    ],
    ability: "Soul Recall — Resurrect fallen units as spectral allies. Repair shields across the battlefield.",
  },
];

function FactionsSection() {
  const [activeFaction, setActiveFaction] = useState("federation");
  const current = factions.find((f) => f.id === activeFaction)!;

  return (
    <section className="py-24 px-6" data-testid="section-factions">
      <div className="max-w-6xl mx-auto">
        <motion.div className="text-center mb-16" {...fadeUp}>
          <Badge variant="outline" className="mb-4 px-3 py-1">
            <Layers className="w-3.5 h-3.5 mr-1.5" />
            Three Factions
          </Badge>
          <h2 className="text-4xl md:text-5xl font-bold mb-4">Choose Your Side</h2>
          <p className="text-muted-foreground max-w-xl mx-auto">
            Three powers clash for dominance over the shattered galaxy. Each with unique
            units, abilities, and strategies.
          </p>
        </motion.div>

        <Tabs value={activeFaction} onValueChange={setActiveFaction} className="w-full">
          <TabsList className="grid grid-cols-3 w-full max-w-lg mx-auto mb-10 bg-card">
            {factions.map((f) => (
              <TabsTrigger
                key={f.id}
                value={f.id}
                className="gap-2 data-[state=active]:bg-secondary"
                data-testid={`tab-faction-${f.id}`}
              >
                <f.icon className="w-4 h-4" />
                <span className="hidden sm:inline">{f.name.split(" ")[0]}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          {factions.map((faction) => (
              <TabsContent key={faction.id} value={faction.id} className="mt-0">
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                >
                  <Card className={`overflow-visible border ${faction.borderAccent}`} data-testid={`card-faction-${faction.id}`}>
                    <div className="grid md:grid-cols-2 gap-0">
                      <div className="relative aspect-video md:aspect-auto">
                        <img
                          src={faction.image}
                          alt={faction.name}
                          className="w-full h-full object-cover rounded-t-md md:rounded-l-md md:rounded-tr-none"
                        />
                        <div className={`absolute inset-0 bg-gradient-to-r ${faction.bgAccent} rounded-t-md md:rounded-l-md md:rounded-tr-none`} />
                      </div>

                      <div className="p-6 md:p-8 flex flex-col justify-center">
                        <div className="flex items-center gap-3 mb-2">
                          <faction.icon className={`w-6 h-6 ${faction.color}`} />
                          <h3 className="text-2xl md:text-3xl font-bold" data-testid={`text-faction-name-${faction.id}`}>{faction.name}</h3>
                        </div>
                        <p className={`text-sm uppercase tracking-widest mb-4 ${faction.color}`}>
                          {faction.subtitle}
                        </p>
                        <p className="text-muted-foreground mb-6">{faction.philosophy}</p>

                        <div className="space-y-3 mb-6">
                          {faction.units.map((unit) => (
                            <div key={unit.name} className="flex items-start gap-3" data-testid={`card-unit-${unit.name.toLowerCase().replace(/\s/g, "-")}`}>
                              <div className="p-2 rounded-md bg-secondary shrink-0">
                                <unit.icon className="w-4 h-4 text-foreground" />
                              </div>
                              <div>
                                <p className="font-semibold text-sm" data-testid={`text-unit-name-${unit.name.toLowerCase().replace(/\s/g, "-")}`}>{unit.name}</p>
                                <p className="text-xs text-muted-foreground">{unit.desc}</p>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="p-4 rounded-md bg-secondary/50" data-testid={`text-ability-${faction.id}`}>
                          <div className="flex items-start gap-2">
                            <Zap className={`w-4 h-4 mt-0.5 shrink-0 ${faction.color}`} />
                            <div>
                              <p className="text-xs uppercase tracking-wider text-muted-foreground mb-1">Unique Ability</p>
                              <p className="text-sm">{faction.ability}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              </TabsContent>
            ))}
        </Tabs>
      </div>
    </section>
  );
}

const campaignActs = [
  {
    act: "Prologue",
    title: "Colony Under Fire",
    desc: "You are Jekyl 'Fox' Wayne, a young officer on the galactic frontier. Your colony is attacked by the Cult of the Architects seeking an ancient artifact. You must survive the onslaught and escape.",
    icon: Crosshair,
  },
  {
    act: "Act I",
    title: "Saving the Fleet",
    desc: "Fox escapes on the last ship and joins Admiral Stone's Federation fleet. Together you hold the front line, only to discover that the Chaos Corporation is secretly selling weapons to both sides, fueling the war.",
    icon: Shield,
  },
  {
    act: "Act II",
    title: "The Hunt for the Blueprints",
    desc: "Fox journeys to neutral space, to the station 'The Dome.' There he confronts the Corporation's mercenary leader — a former friend — and uncovers that the Empire fell from betrayal within. The artifact can control minds.",
    icon: Map,
  },
  {
    act: "Act III",
    title: "Battle for the Throne",
    desc: "Fox assembles a ragtag fleet of loyal soldiers and former enemies to storm the Cult's capital world, where their leader attempts to merge all artifacts and ascend to godhood.",
    icon: Sword,
  },
  {
    act: "Epilogue",
    title: "Ruins and Awakening",
    desc: "Fox destroys the artifact, but the galaxy lies in ruins. In the final cinematic, somewhere in deep space, the real Architects stir from their eternal slumber...",
    icon: Sparkles,
  },
];

function CampaignSection() {
  return (
    <section className="py-24 px-6 relative" data-testid="section-campaign">
      <div className="absolute inset-0 bg-gradient-to-b from-card/50 via-transparent to-card/50 pointer-events-none" />
      <div className="max-w-5xl mx-auto relative">
        <motion.div className="text-center mb-16" {...fadeUp}>
          <Badge variant="outline" className="mb-4 px-3 py-1">
            <Globe className="w-3.5 h-3.5 mr-1.5" />
            Story Campaign
          </Badge>
          <h2 className="text-4xl md:text-5xl font-bold mb-4">The Great War</h2>
          <p className="text-muted-foreground max-w-xl mx-auto">
            A sweeping three-act campaign following Jekyl "Fox" Wayne as he
            uncovers the truth behind the fall of the Galactic Empire.
          </p>
        </motion.div>

        <div className="relative">
          <div className="absolute left-[27px] top-0 bottom-0 w-px bg-gradient-to-b from-transparent via-primary/40 to-transparent hidden md:block" />

          <motion.div className="space-y-6" variants={stagger} initial="initial" whileInView="animate" viewport={{ once: true, amount: 0.2 }}>
            {campaignActs.map((act, i) => (
              <motion.div key={act.act} variants={fadeUp}>
                <div className="flex items-start gap-6">
                  <div className="hidden md:flex shrink-0 w-14 h-14 rounded-md bg-card border border-border items-center justify-center relative z-10">
                    <act.icon className="w-5 h-5 text-primary" />
                  </div>

                  <Card className="flex-1 p-5 md:p-6 hover-elevate" data-testid={`card-campaign-${i}`}>
                    <div className="flex items-center gap-3 mb-2">
                      <Badge variant="secondary" className="text-xs">{act.act}</Badge>
                      <h3 className="text-lg font-bold" data-testid={`text-campaign-title-${i}`}>{act.title}</h3>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{act.desc}</p>
                  </Card>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}

const gameplayFeatures = [
  {
    title: "Command Module Base",
    desc: "Build your headquarters on asteroids and planetoids. Manage Minerals and Gellium Crystals to power your war machine.",
    icon: Hexagon,
  },
  {
    title: "Hero Progression",
    desc: "Campaign heroes like Fox level up, unlocking powerful active abilities that turn the tide of battle.",
    icon: Star,
  },
  {
    title: "Flanking Tactics",
    desc: "Heavy units have strong frontal armor but exposed rear. Outmaneuver your enemy for devastating flanking strikes.",
    icon: Target,
  },
  {
    title: "Resource Control",
    desc: "Fight over gas giants and asteroid fields for Gellium Crystals — the galaxy's most precious resource.",
    icon: Gem,
  },
];

function GameplaySection() {
  return (
    <section className="py-24 px-6" data-testid="section-gameplay">
      <div className="max-w-6xl mx-auto">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <motion.div {...fadeUp}>
            <Badge variant="outline" className="mb-4 px-3 py-1">
              <Cpu className="w-3.5 h-3.5 mr-1.5" />
              Gameplay
            </Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              Classic RTS, Reimagined
            </h2>
            <p className="text-muted-foreground mb-8 leading-relaxed">
              Base building, resource gathering, and army management — all set
              across the vast expanse of space. Every tactical decision matters.
            </p>

            <div className="grid sm:grid-cols-2 gap-4">
              {gameplayFeatures.map((feat) => (
                <Card key={feat.title} className="p-4 hover-elevate" data-testid={`card-feature-${feat.title.toLowerCase().replace(/\s/g, "-")}`}>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-md bg-primary/10 shrink-0">
                      <feat.icon className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-sm mb-1" data-testid={`text-feature-title-${feat.title.toLowerCase().replace(/\s/g, "-")}`}>{feat.title}</h4>
                      <p className="text-xs text-muted-foreground leading-relaxed">{feat.desc}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </motion.div>

          <motion.div
            className="relative"
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <div className="relative rounded-md overflow-hidden">
              <img
                src={asset("images/gameplay-base.png")}
                alt="RTS Base Building"
                data-testid="img-gameplay-base"
                className="w-full aspect-video object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background/60 via-transparent to-transparent" />
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

const multiplayerModes = [
  {
    title: "1v1 Ranked",
    desc: "Classic duel to the last unit standing. Climb the ladder from Bronze to Legend.",
    icon: Trophy,
    players: "2 Players",
  },
  {
    title: "2v2 & 3v3 Teams",
    desc: "Coordinate with allies, share resources, and dominate together.",
    icon: Users,
    players: "4-6 Players",
  },
  {
    title: "Outpost Battle",
    desc: "King of the Hill — capture and hold strategic control points across the map.",
    icon: Map,
    players: "2-6 Players",
  },
];

const ranks = [
  { name: "Bronze", color: "text-amber-600" },
  { name: "Silver", color: "text-gray-400" },
  { name: "Gold", color: "text-yellow-400" },
  { name: "Legend", color: "text-purple-400" },
];

const mapTypes = [
  "Asteroid Belt",
  "Nebula Fields",
  "Radiation Zones",
  "Ancient Ruins",
];

function MultiplayerSection() {
  return (
    <section className="py-24 px-6 relative" data-testid="section-multiplayer">
      <div className="absolute inset-0 bg-gradient-to-b from-card/50 via-transparent to-card/50 pointer-events-none" />
      <div className="max-w-6xl mx-auto relative">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          <motion.div
            className="relative order-2 lg:order-1"
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <div className="relative rounded-md overflow-hidden">
              <img
                src={asset("images/multiplayer-battle.png")}
                alt="Multiplayer Battle"
                className="w-full aspect-video object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background/60 via-transparent to-transparent" />
            </div>
          </motion.div>

          <motion.div className="order-1 lg:order-2" {...fadeUp}>
            <Badge variant="outline" className="mb-4 px-3 py-1">
              <Globe className="w-3.5 h-3.5 mr-1.5" />
              Multiplayer
            </Badge>
            <h2 className="text-4xl md:text-5xl font-bold mb-4">
              Conquer Online
            </h2>
            <p className="text-muted-foreground mb-8 leading-relaxed">
              Test your strategies against players worldwide. Ranked
              matchmaking, team battles, and objective-based combat.
            </p>

            <div className="space-y-4 mb-8">
              {multiplayerModes.map((mode) => (
                <Card key={mode.title} className="p-4 hover-elevate" data-testid={`card-mode-${mode.title.toLowerCase().replace(/\s+/g, "-")}`}>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-md bg-primary/10 shrink-0">
                      <mode.icon className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-semibold text-sm" data-testid={`text-mode-title-${mode.title.toLowerCase().replace(/\s+/g, "-")}`}>{mode.title}</h4>
                        <Badge variant="secondary" className="text-xs">{mode.players}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{mode.desc}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Card className="p-4" data-testid="card-rank-system">
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Rank System</p>
                <div className="flex flex-wrap gap-2">
                  {ranks.map((r) => (
                    <Badge key={r.name} variant="secondary" className="text-xs">
                      <span className={r.color}>{r.name}</span>
                    </Badge>
                  ))}
                </div>
              </Card>
              <Card className="p-4" data-testid="card-map-types">
                <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Map Types</p>
                <div className="flex flex-wrap gap-2">
                  {mapTypes.map((m) => (
                    <Badge key={m} variant="secondary" className="text-xs">{m}</Badge>
                  ))}
                </div>
              </Card>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function FooterSection() {
  return (
    <footer className="py-16 px-6 border-t border-border/50" data-testid="section-footer">
      <div className="max-w-5xl mx-auto text-center">
        <h2 className="text-3xl md:text-4xl font-bold mb-2" data-testid="text-footer-title">
          <span className="text-foreground">STAR</span>
          <span className="text-primary">LEGION</span>
        </h2>
        <p className="text-sm text-muted-foreground tracking-widest uppercase mb-6" data-testid="text-footer-subtitle">
          Epoch of Schism
        </p>
        <p className="text-xs text-muted-foreground max-w-md mx-auto mb-8" data-testid="text-footer-desc">
          A concept for a sci-fi real-time strategy game inspired by the
          mechanics of Ancient Wars: Sparta. Three factions. One galaxy. Infinite
          possibilities.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
          <span>Game Concept Document</span>
          <span className="hidden sm:inline">|</span>
          <span>RTS Genre</span>
          <span className="hidden sm:inline">|</span>
          <span>Sci-Fi Universe</span>
        </div>
      </div>
    </footer>
  );
}

export default function Home() {
  return (
    <ScrollArea className="h-screen">
      <div className="min-h-screen">
        <HeroSection />
        <FactionsSection />
        <CampaignSection />
        <GameplaySection />
        <MultiplayerSection />
        <FooterSection />
      </div>
    </ScrollArea>
  );
}
