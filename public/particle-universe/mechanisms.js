// Authored mechanism ledger. A mechanism is a governing process, not a mode,
// color, seed, camera view, count preset, or a duplicate use of a shared rule.
// GPU and visual statuses remain false until independently measured.
export const CATALOG_VERSION='particle-universe-catalog-1';
export const sourceSnapshot={
  "public/particle-compute-atlas/modes/agents.js": "27766cf78589c2517a55e8cf2ae4b12f22a95aca4e26c486101d63aa81ceab88",
  "public/particle-compute-atlas/modes/physics.js": "a1bb5d674387a3a669c8f8f1151fe82a85b3d76a78a299556c9612fd64f44c42",
  "public/particle-compute-atlas/modes/patterns.js": "1ffc223752527091686dfd1e6d5bc4a870fb5722fd4902b5c86c906a8e5bd357",
  "public/particle-compute-atlas/shaders.js": "600104cda4dbc88e27b25af8b6658747aa6176aca9fe0985b2744f2ef0c8f799"
};
export const modeSnapshots={
  "boids-flocking": {
    "id": "boids-flocking",
    "title": "Boids · the shape of a flock",
    "dimension": 2,
    "module": "agents",
    "controls": [
      {
        "label": "Separation",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 1.5
      },
      {
        "label": "Alignment",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 1.1
      },
      {
        "label": "Cohesion",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 0.8
      },
      {
        "label": "Obstacle radius",
        "min": 0.02,
        "max": 0.4,
        "step": 0.01,
        "value": 0.16
      }
    ],
    "limits": "Spatial bins inspect a bounded local sample; crowded bins use at most 32 neighbors per cell. The obstacle is a repulsive disk."
  },
  "n-body-gravity": {
    "id": "n-body-gravity",
    "title": "N-body gravity",
    "dimension": 3,
    "module": "physics",
    "controls": [
      {
        "label": "Gravity",
        "min": 0.05,
        "max": 2,
        "step": 0.05,
        "value": 0.55
      },
      {
        "label": "Softening radius",
        "min": 0.03,
        "max": 0.3,
        "step": 0.01,
        "value": 0.12
      },
      {
        "label": "Drag",
        "min": 0,
        "max": 0.7,
        "step": 0.01,
        "value": 0.015
      },
      {
        "label": "Initial orbital spin",
        "min": 0.1,
        "max": 2,
        "step": 0.05,
        "value": 0.7
      }
    ],
    "limits": "Approximate projected 16×16 particle-mesh gravity; vertical confinement. This is not exact all-pairs N-body and does not conserve exact energy."
  },
  "slime-mold": {
    "id": "slime-mold",
    "title": "Slime Mold",
    "dimension": 2,
    "module": "patterns",
    "controls": [
      {
        "label": "Sensor reach",
        "min": 0.015,
        "max": 0.15,
        "step": 0.005,
        "value": 0.065
      },
      {
        "label": "Sensor angle",
        "min": 0.15,
        "max": 1.5,
        "step": 0.05,
        "value": 0.65
      },
      {
        "label": "Turning speed",
        "min": 0.5,
        "max": 14,
        "step": 0.5,
        "value": 6
      },
      {
        "label": "Trail diffusion",
        "min": 0.01,
        "max": 0.24,
        "step": 0.01,
        "value": 0.18
      },
      {
        "label": "Evaporation",
        "min": 0.001,
        "max": 0.08,
        "step": 0.001,
        "value": 0.012
      },
      {
        "label": "Deposit rate",
        "min": 0.005,
        "max": 0.15,
        "step": 0.005,
        "value": 0.045
      },
      {
        "label": "Agent speed",
        "min": 0.02,
        "max": 0.25,
        "step": 0.01,
        "value": 0.1
      }
    ],
    "limits": "A two-dimensional Physarum-inspired transport toy. Trail sensing, deposition, diffusion and evaporation run on the GPU."
  },
  "reaction-diffusion": {
    "id": "reaction-diffusion",
    "title": "Reaction–Diffusion",
    "dimension": 2,
    "module": "patterns",
    "controls": [
      {
        "label": "Feed rate",
        "min": 0.01,
        "max": 0.09,
        "step": 0.001,
        "value": 0.036
      },
      {
        "label": "Kill rate",
        "min": 0.03,
        "max": 0.075,
        "step": 0.001,
        "value": 0.062
      },
      {
        "label": "Reactant diffusion",
        "min": 0.05,
        "max": 0.24,
        "step": 0.005,
        "value": 0.16
      },
      {
        "label": "Autocatalyst diffusion",
        "min": 0.015,
        "max": 0.14,
        "step": 0.005,
        "value": 0.08
      },
      {
        "label": "Reaction speed",
        "min": 0.1,
        "max": 1,
        "step": 0.05,
        "value": 0.9
      }
    ],
    "limits": "Gray–Scott two-field stencil on a 128 × 128 GPU lattice. Particle count controls visual samples; chemistry resolution stays 128². Try feed 0.036 / kill 0.062 for spots or 0.025 / 0.055 for stripes."
  },
  "ant-colonies": {
    "id": "ant-colonies",
    "title": "Ant Colonies",
    "dimension": 2,
    "module": "patterns",
    "controls": [
      {
        "label": "Food distance",
        "min": 0.25,
        "max": 0.83,
        "step": 0.01,
        "value": 0.65
      },
      {
        "label": "Pheromone evaporation",
        "min": 0.001,
        "max": 0.06,
        "step": 0.001,
        "value": 0.012
      },
      {
        "label": "Pheromone diffusion",
        "min": 0.01,
        "max": 0.24,
        "step": 0.01,
        "value": 0.16
      },
      {
        "label": "Sensor reach",
        "min": 0.025,
        "max": 0.15,
        "step": 0.005,
        "value": 0.07
      },
      {
        "label": "Ant speed",
        "min": 0.03,
        "max": 0.26,
        "step": 0.01,
        "value": 0.18
      },
      {
        "label": "Trail deposit",
        "min": 0.005,
        "max": 0.12,
        "step": 0.005,
        "value": 0.045
      },
      {
        "label": "Home attraction",
        "min": 0.1,
        "max": 3,
        "step": 0.1,
        "value": 1.5
      },
      {
        "label": "Food renewal",
        "min": 0.001,
        "max": 0.08,
        "step": 0.001,
        "value": 0.015
      }
    ],
    "limits": "A two-pheromone foraging model with a regenerating food field. Drag to steer a trail; hold to create an avoidance obstacle. Nest is left; two food patches are right."
  },
  "sph-fluid": {
    "id": "sph-fluid",
    "title": "SPH fluid",
    "dimension": 2,
    "module": "physics",
    "controls": [
      {
        "label": "Rest density",
        "min": 0.5,
        "max": 10,
        "step": 0.1,
        "value": 6
      },
      {
        "label": "Pressure stiffness",
        "min": 0.05,
        "max": 2,
        "step": 0.05,
        "value": 0.65
      },
      {
        "label": "Viscosity",
        "min": 0,
        "max": 5,
        "step": 0.1,
        "value": 1.3
      },
      {
        "label": "Gravity",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.7
      },
      {
        "label": "Pointer vortex",
        "min": 0,
        "max": 4,
        "step": 0.1,
        "value": 1
      }
    ],
    "limits": "Weakly compressible 2D SPH-style teaching fluid, bounded neighbor sampling. Density and pressure use dimensionless units; a small fixed timestep limits instability."
  },
  "galactic-collisions": {
    "id": "galactic-collisions",
    "title": "Galactic collisions",
    "dimension": 3,
    "module": "physics",
    "controls": [
      {
        "label": "Tidal gravity",
        "min": 0.05,
        "max": 2,
        "step": 0.05,
        "value": 0.5
      },
      {
        "label": "Core softening",
        "min": 0.03,
        "max": 0.3,
        "step": 0.01,
        "value": 0.1
      },
      {
        "label": "Encounter speed",
        "min": 0.05,
        "max": 0.7,
        "step": 0.01,
        "value": 0.16
      },
      {
        "label": "Initial disk spin",
        "min": 0.1,
        "max": 2,
        "step": 0.1,
        "value": 0.8
      },
      {
        "label": "Core attraction",
        "min": 0,
        "max": 1,
        "step": 0.02,
        "value": 0.2
      }
    ],
    "limits": "Projected particle-mesh gravity with two softened analytic cores; disks and particles have 3D inclinations. Cores move along an approximate encounter trajectory, not a full cosmological solver."
  },
  "artificial-life": {
    "id": "artificial-life",
    "title": "Artificial life · a finite garden",
    "dimension": 2,
    "module": "agents",
    "controls": [
      {
        "label": "Resource renewal",
        "min": 0.05,
        "max": 3,
        "step": 0.05,
        "value": 1
      },
      {
        "label": "Metabolism",
        "min": 0.05,
        "max": 1.5,
        "step": 0.025,
        "value": 0.32
      },
      {
        "label": "Mutation amplitude",
        "min": 0,
        "max": 0.35,
        "step": 0.005,
        "value": 0.06
      },
      {
        "label": "Birth threshold",
        "min": 0.7,
        "max": 2.5,
        "step": 0.05,
        "value": 1.3
      },
      {
        "label": "Lifespan (seconds)",
        "min": 8,
        "max": 90,
        "step": 1,
        "value": 38
      }
    ],
    "limits": "A fictional fixed-capacity evolutionary model. Births copy a living parent into a vacant GPU slot; the capacity is the selected count, not a promise of unlimited growth."
  },
  "neural-particle-brain": {
    "id": "neural-particle-brain",
    "title": "Neural particles · waves of activation",
    "dimension": 2,
    "module": "agents",
    "controls": [
      {
        "label": "Excitatory coupling",
        "min": 0,
        "max": 8,
        "step": 0.05,
        "value": 3.4
      },
      {
        "label": "Inhibitory gain",
        "min": 0,
        "max": 6,
        "step": 0.05,
        "value": 1.6
      },
      {
        "label": "Firing threshold",
        "min": 0.2,
        "max": 2,
        "step": 0.025,
        "value": 0.8
      },
      {
        "label": "Plasticity rate",
        "min": 0,
        "max": 2,
        "step": 0.025,
        "value": 0.3
      }
    ],
    "limits": "Toy neural network, not a human brain scan or a model of human cognition. Links are local spatial contacts; a periodic pacemaker sustains activity."
  },
  "predator-prey": {
    "id": "predator-prey",
    "title": "Predator & prey · pursuit cycles",
    "dimension": 2,
    "module": "agents",
    "controls": [
      {
        "label": "Predator capacity",
        "min": 0.03,
        "max": 0.45,
        "step": 0.01,
        "value": 0.16
      },
      {
        "label": "Prey forage",
        "min": 0.1,
        "max": 2,
        "step": 0.05,
        "value": 0.8
      },
      {
        "label": "Hunting speed",
        "min": 0.08,
        "max": 0.7,
        "step": 0.01,
        "value": 0.28
      },
      {
        "label": "Hunter metabolism",
        "min": 0.02,
        "max": 0.8,
        "step": 0.01,
        "value": 0.19
      },
      {
        "label": "Reproduction",
        "min": 0,
        "max": 3,
        "step": 0.05,
        "value": 0.9
      }
    ],
    "limits": "A fictional spatial ecosystem with bounded slot reproduction. The predator fraction allocates capacity; live populations depend on feeding and mortality."
  },
  "nanomachine-construction": {
    "id": "nanomachine-construction",
    "title": "Nanomachines · assemble & repair",
    "dimension": 3,
    "module": "agents",
    "controls": [
      {
        "label": "Target shape (0–3)",
        "min": 0,
        "max": 3,
        "step": 1,
        "value": 0
      },
      {
        "label": "Assembly force",
        "min": 0.1,
        "max": 8,
        "step": 0.1,
        "value": 3
      },
      {
        "label": "Collision avoidance",
        "min": 0,
        "max": 3,
        "step": 0.05,
        "value": 0.6
      },
      {
        "label": "Repair delay (seconds)",
        "min": 0,
        "max": 5,
        "step": 0.1,
        "value": 0.7
      },
      {
        "label": "Damage radius",
        "min": 0.04,
        "max": 0.5,
        "step": 0.01,
        "value": 0.2
      }
    ],
    "limits": "A decentralized assignment and spring-docking approximation, not molecular manufacturing. The progress chart measures workers within the docking tolerance. Shape 0 sphere, 1 cube, 2 helix, 3 bridge."
  },
  "ferrofluid": {
    "id": "ferrofluid",
    "title": "Ferrofluid",
    "dimension": 3,
    "module": "physics",
    "controls": [
      {
        "label": "Pole strength",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.2
      },
      {
        "label": "Dipole coupling",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.2
      },
      {
        "label": "Cohesion",
        "min": 0,
        "max": 2,
        "step": 0.1,
        "value": 0.7
      },
      {
        "label": "Viscosity",
        "min": 0.2,
        "max": 6,
        "step": 0.1,
        "value": 3
      },
      {
        "label": "Pole height",
        "min": 0.05,
        "max": 0.8,
        "step": 0.01,
        "value": 0.35
      }
    ],
    "limits": "Simplified induced dipoles coupled to a finite-wavelength normal-field surface instability; not full magnetohydrodynamics. Seeded surface noise grows into bounded peaks around a draggable pole."
  },
  "particle-life": {
    "id": "particle-life",
    "title": "Particle Life",
    "dimension": 2,
    "module": "patterns",
    "controls": [
      {
        "label": "Attraction strength",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 1.5
      },
      {
        "label": "Core repulsion",
        "min": 0.1,
        "max": 6,
        "step": 0.1,
        "value": 2.5
      },
      {
        "label": "Interaction radius",
        "min": 0.025,
        "max": 0.12,
        "step": 0.005,
        "value": 0.08
      },
      {
        "label": "Cyclic attraction",
        "min": -1,
        "max": 1,
        "step": 0.05,
        "value": 0.75
      },
      {
        "label": "Same-species attraction",
        "min": -1,
        "max": 1,
        "step": 0.05,
        "value": 0.35
      },
      {
        "label": "Reverse coupling",
        "min": -1,
        "max": 1,
        "step": 0.05,
        "value": 0.6
      },
      {
        "label": "Damping",
        "min": 0.05,
        "max": 4,
        "step": 0.05,
        "value": 1.5
      }
    ],
    "limits": "A generated four-species attraction matrix, with finite-radius GPU grid neighbors. Matrix export uses the same coefficients as the WGSL kernel; species indices run 0–3."
  },
  "sand-and-erosion": {
    "id": "sand-and-erosion",
    "title": "Sand & erosion",
    "dimension": 2,
    "module": "physics",
    "controls": [
      {
        "label": "Water flux",
        "min": 0.05,
        "max": 2,
        "step": 0.05,
        "value": 0.65
      },
      {
        "label": "Erosion rate",
        "min": 0,
        "max": 0.7,
        "step": 0.01,
        "value": 0.18
      },
      {
        "label": "Sediment deposition",
        "min": 0,
        "max": 0.8,
        "step": 0.01,
        "value": 0.25
      },
      {
        "label": "Talus angle",
        "min": 0.005,
        "max": 0.15,
        "step": 0.005,
        "value": 0.02
      },
      {
        "label": "Avalanche rate",
        "min": 0,
        "max": 0.25,
        "step": 0.01,
        "value": 0.1
      }
    ],
    "limits": "Height-field hydraulic erosion plus granular talus relaxation; particles are water/sediment parcels. A dimensionless cellular terrain approximation, not discrete grain contacts."
  },
  "fire-and-smoke": {
    "id": "fire-and-smoke",
    "title": "Fire & smoke",
    "dimension": 3,
    "module": "physics",
    "controls": [
      {
        "label": "Buoyancy",
        "min": 0.1,
        "max": 3,
        "step": 0.1,
        "value": 1.3
      },
      {
        "label": "Curl turbulence",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1
      },
      {
        "label": "Cooling",
        "min": 0.03,
        "max": 1.2,
        "step": 0.03,
        "value": 0.25
      },
      {
        "label": "Fuel burn",
        "min": 0.1,
        "max": 3,
        "step": 0.1,
        "value": 1
      },
      {
        "label": "Obstacle radius",
        "min": 0,
        "max": 0.35,
        "step": 0.01,
        "value": 0.13
      }
    ],
    "limits": "Lagrangian buoyant tracer approximation with analytic curl-like turbulence, local temperature deposition and cooling; not a combustion chemistry solver."
  },
  "electric-plasma": {
    "id": "electric-plasma",
    "title": "Electric plasma",
    "dimension": 3,
    "module": "physics",
    "controls": [
      {
        "label": "Electric field",
        "min": -2,
        "max": 2,
        "step": 0.05,
        "value": 0.25
      },
      {
        "label": "Magnetic field",
        "min": -5,
        "max": 5,
        "step": 0.1,
        "value": 1.4
      },
      {
        "label": "Coulomb coupling",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.45
      },
      {
        "label": "Collision damping",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.15
      },
      {
        "label": "Initial positive fraction",
        "min": 0.05,
        "max": 0.95,
        "step": 0.05,
        "value": 0.5
      }
    ],
    "limits": "Softened local Coulomb forces and a bounded explicit Lorentz step in dimensionless units; a teaching plasma, not a self-consistent Maxwell solver."
  },
  "social-consensus": {
    "id": "social-consensus",
    "title": "Social consensus · six synthetic communities",
    "dimension": 2,
    "module": "agents",
    "controls": [
      {
        "label": "Confidence bound",
        "min": 0.02,
        "max": 2,
        "step": 0.02,
        "value": 0.45
      },
      {
        "label": "Influence rate",
        "min": 0,
        "max": 5,
        "step": 0.05,
        "value": 1
      },
      {
        "label": "Stubborn fraction",
        "min": 0,
        "max": 0.8,
        "step": 0.01,
        "value": 0.08
      },
      {
        "label": "Bridge contacts",
        "min": 0,
        "max": 2,
        "step": 0.025,
        "value": 0.25
      }
    ],
    "limits": "A toy opinion model, not real-world forecasting. Community links and bridge contacts are synthetic; color encodes opinion from blue (−1) to amber (+1)."
  },
  "crowd-evacuation": {
    "id": "crowd-evacuation",
    "title": "Crowd evacuation · two narrow exits",
    "dimension": 2,
    "module": "agents",
    "controls": [
      {
        "label": "Desired speed",
        "min": 0.06,
        "max": 0.7,
        "step": 0.01,
        "value": 0.28
      },
      {
        "label": "Personal space",
        "min": 0,
        "max": 5,
        "step": 0.05,
        "value": 1.5
      },
      {
        "label": "Door half-width",
        "min": 0.035,
        "max": 0.28,
        "step": 0.005,
        "value": 0.085
      },
      {
        "label": "Goal response",
        "min": 0.2,
        "max": 8,
        "step": 0.1,
        "value": 3
      }
    ],
    "limits": "A toy social-force crowd, not a building safety assessment. Exit width changes both the wall openings and goal capture radius. Click to introduce a repulsive obstacle."
  },
  "ecosystem-food-web": {
    "id": "ecosystem-food-web",
    "title": "Food web · matter returns to the soil",
    "dimension": 2,
    "module": "agents",
    "controls": [
      {
        "label": "Primary productivity",
        "min": 0.1,
        "max": 2.5,
        "step": 0.05,
        "value": 1
      },
      {
        "label": "Grazer feeding",
        "min": 0.1,
        "max": 4,
        "step": 0.05,
        "value": 1.4
      },
      {
        "label": "Predator feeding",
        "min": 0.1,
        "max": 5,
        "step": 0.05,
        "value": 2
      },
      {
        "label": "Mortality cost",
        "min": 0.01,
        "max": 0.8,
        "step": 0.01,
        "value": 0.18
      },
      {
        "label": "Reproduction rate",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.8
      }
    ],
    "limits": "A fictional four-level ecosystem. Fixed vacant slots are colonized by a living parent; the nutrient and detritus fields approximate recycling."
  },
  "crystal-growth": {
    "id": "crystal-growth",
    "title": "Crystal Growth",
    "dimension": 2,
    "module": "patterns",
    "controls": [
      {
        "label": "Supersaturation",
        "min": 0.1,
        "max": 3,
        "step": 0.1,
        "value": 1.2
      },
      {
        "label": "Adhesion",
        "min": 0.05,
        "max": 1,
        "step": 0.05,
        "value": 0.85
      },
      {
        "label": "Sixfold anisotropy",
        "min": 0,
        "max": 1,
        "step": 0.05,
        "value": 0.8
      },
      {
        "label": "Temperature",
        "min": 0.05,
        "max": 1,
        "step": 0.05,
        "value": 0.3
      },
      {
        "label": "Inward drift",
        "min": 0,
        "max": 0.3,
        "step": 0.01,
        "value": 0.08
      }
    ],
    "limits": "Diffusion-limited aggregation on a 128² occupancy field, with sixfold adhesion bias. Temperature controls walker diffusion and attachment. This is a morphology toy, not molecular crystal prediction."
  },
  "planet-formation": {
    "id": "planet-formation",
    "title": "Planet formation",
    "dimension": 3,
    "module": "physics",
    "controls": [
      {
        "label": "Stellar gravity",
        "min": 0.03,
        "max": 0.5,
        "step": 0.01,
        "value": 0.13
      },
      {
        "label": "Collision probability",
        "min": 0,
        "max": 1,
        "step": 0.05,
        "value": 0.45
      },
      {
        "label": "Gas drag",
        "min": 0,
        "max": 0.5,
        "step": 0.01,
        "value": 0.025
      },
      {
        "label": "Initial orbital spin",
        "min": 0.3,
        "max": 1.5,
        "step": 0.05,
        "value": 1
      }
    ],
    "limits": "Dimensionless, softened central gravity with local pair accretion and gas drag. Pair matching conserves represented mass; global orbital energy is intentionally dissipated. Reset after changing initial spin."
  },
  "swarm-robotics": {
    "id": "swarm-robotics",
    "title": "Swarm robotics · inspect together",
    "dimension": 2,
    "module": "agents",
    "controls": [
      {
        "label": "Robot speed",
        "min": 0.03,
        "max": 0.45,
        "step": 0.01,
        "value": 0.17
      },
      {
        "label": "Avoidance",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 1
      },
      {
        "label": "Inspection radius",
        "min": 0.01,
        "max": 0.15,
        "step": 0.005,
        "value": 0.04
      },
      {
        "label": "Revisit decay",
        "min": 0,
        "max": 0.2,
        "step": 0.005,
        "value": 0.025
      },
      {
        "label": "Central obstacle",
        "min": 0.03,
        "max": 0.35,
        "step": 0.01,
        "value": 0.17
      }
    ],
    "limits": "A decentralized coverage controller. The coverage field records inspection history; the progress chart measures each robot’s local sector coverage. The central disk and held pointer are obstacles."
  },
  "mycelium-networks": {
    "id": "mycelium-networks",
    "title": "Mycelium Networks",
    "dimension": 2,
    "module": "patterns",
    "controls": [
      {
        "label": "Tip growth speed",
        "min": 0.015,
        "max": 0.2,
        "step": 0.005,
        "value": 0.085
      },
      {
        "label": "Branch rate",
        "min": 0.01,
        "max": 1,
        "step": 0.01,
        "value": 0.24
      },
      {
        "label": "Sensor reach",
        "min": 0.03,
        "max": 0.2,
        "step": 0.005,
        "value": 0.1
      },
      {
        "label": "Weak-edge pruning",
        "min": 0.0001,
        "max": 0.025,
        "step": 0.0001,
        "value": 0.002
      },
      {
        "label": "Nutrient supply",
        "min": 0.005,
        "max": 0.1,
        "step": 0.005,
        "value": 0.04
      },
      {
        "label": "Reinforcement",
        "min": 0.02,
        "max": 0.5,
        "step": 0.01,
        "value": 0.18
      }
    ],
    "limits": "A fixed-capacity tip pool and a persistent reinforcement field approximate a fungal transport network. Tip branching, nutrient uptake, return delivery and pruning are synthetic rules."
  },
  "ocean-currents": {
    "id": "ocean-currents",
    "title": "Ocean currents",
    "dimension": 2,
    "module": "physics",
    "controls": [
      {
        "label": "Current speed",
        "min": 0.02,
        "max": 1,
        "step": 0.02,
        "value": 0.35
      },
      {
        "label": "Vorticity",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.7
      },
      {
        "label": "Viscosity",
        "min": 0.01,
        "max": 0.24,
        "step": 0.01,
        "value": 0.1
      },
      {
        "label": "Island radius",
        "min": 0.06,
        "max": 0.35,
        "step": 0.01,
        "value": 0.17
      },
      {
        "label": "Obstacle motion",
        "min": 0,
        "max": 0.5,
        "step": 0.02,
        "value": 0.14
      }
    ],
    "limits": "Semi-Lagrangian velocity advection, viscous stencil and one iterative pressure-relaxation sweep per frame, with analytic wake forcing. Incompressibility is approximate and dimensionless."
  },
  "molecular-dynamics": {
    "id": "molecular-dynamics",
    "title": "Molecular dynamics",
    "dimension": 2,
    "module": "physics",
    "controls": [
      {
        "label": "Temperature",
        "min": 0.01,
        "max": 1,
        "step": 0.01,
        "value": 0.16
      },
      {
        "label": "Attraction epsilon",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.8
      },
      {
        "label": "Collision diameter",
        "min": 0.006,
        "max": 0.025,
        "step": 0.001,
        "value": 0.012
      },
      {
        "label": "Thermostat strength",
        "min": 0,
        "max": 3,
        "step": 0.05,
        "value": 0.65
      }
    ],
    "limits": "Reduced Lennard–Jones-like units, bounded neighbor lists, softened/capped forces and a timestep-limited explicit integrator. A pedagogical approximation; monitor kinetic temperature and finite-state counts."
  },
  "immune-system-agents": {
    "id": "immune-system-agents",
    "title": "Immune agents · a fictional defense",
    "dimension": 2,
    "module": "agents",
    "controls": [
      {
        "label": "Contact transmission",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 0.8
      },
      {
        "label": "Pathogen replication",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 0.9
      },
      {
        "label": "Recognition",
        "min": 0.05,
        "max": 4,
        "step": 0.05,
        "value": 1
      },
      {
        "label": "Clearance strength",
        "min": 0.05,
        "max": 5,
        "step": 0.05,
        "value": 1.4
      },
      {
        "label": "Memory acquisition",
        "min": 0,
        "max": 2,
        "step": 0.025,
        "value": 0.4
      }
    ],
    "limits": "Entirely fictional and educational. No clinical claims, disease parameters, treatment advice, or human biological calibration. Cyan patrols, amber memory patrols, magenta invaders, green hosts; red hosts are infected."
  },
  "lightning-propagation": {
    "id": "lightning-propagation",
    "title": "Lightning Propagation",
    "dimension": 2,
    "module": "patterns",
    "controls": [
      {
        "label": "Applied voltage",
        "min": 0.2,
        "max": 3,
        "step": 0.05,
        "value": 1.4
      },
      {
        "label": "Dielectric exponent",
        "min": 0.3,
        "max": 4,
        "step": 0.1,
        "value": 1.5
      },
      {
        "label": "Branching disorder",
        "min": 0,
        "max": 1,
        "step": 0.05,
        "value": 0.55
      },
      {
        "label": "Growth probability",
        "min": 0.01,
        "max": 0.8,
        "step": 0.01,
        "value": 0.3
      },
      {
        "label": "Ground electrode X",
        "min": -0.8,
        "max": 0.8,
        "step": 0.05,
        "value": 0.25
      }
    ],
    "limits": "Potential-weighted stochastic lattice leaders with sparse forks and one Jacobi potential sweep per step. Growth is phase-by-phase and seed-controlled; this is not a calibrated lightning forecast."
  },
  "particle-tornadoes": {
    "id": "particle-tornadoes",
    "title": "Particle tornadoes",
    "dimension": 3,
    "module": "physics",
    "controls": [
      {
        "label": "Swirl",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.5
      },
      {
        "label": "Pressure gradient",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.1
      },
      {
        "label": "Updraft",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.65
      },
      {
        "label": "Dissipation",
        "min": 0.02,
        "max": 1,
        "step": 0.02,
        "value": 0.18
      },
      {
        "label": "Secondary vortices",
        "min": 0,
        "max": 3,
        "step": 1,
        "value": 2
      }
    ],
    "limits": "Kinematic pressure-gradient-inspired vortex model in dimensionless units. The funnel is a particle flow, not a weather forecast or atmospheric CFD simulation."
  },
  "living-typography": {
    "id": "living-typography",
    "title": "Living typography",
    "dimension": 3,
    "module": "typography",
    "controls": [
      {
        "label": "Spring stiffness",
        "min": 0.1,
        "max": 8,
        "step": 0.1,
        "value": 3
      },
      {
        "label": "Damping",
        "min": 0.1,
        "max": 5,
        "step": 0.1,
        "value": 2
      },
      {
        "label": "Swarm turbulence",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.15
      },
      {
        "label": "Letter depth",
        "min": 0,
        "max": 0.5,
        "step": 0.01,
        "value": 0.08
      }
    ],
    "limits": "Text is raster-sampled once on the CPU. All particle motion, springs and neighbor avoidance run in WebGPU compute. Orbit to inspect the shallow 3D letter volume."
  },
  "procedural-cities": {
    "id": "procedural-cities",
    "title": "Procedural Cities",
    "dimension": 2,
    "module": "patterns",
    "controls": [
      {
        "label": "Intersection branching",
        "min": 0,
        "max": 1,
        "step": 0.05,
        "value": 0.45
      },
      {
        "label": "Settlement demand",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.8
      },
      {
        "label": "Terrain tolerance",
        "min": 0.1,
        "max": 1,
        "step": 0.05,
        "value": 0.55
      },
      {
        "label": "Hub count",
        "min": 1,
        "max": 4,
        "step": 1,
        "value": 2
      },
      {
        "label": "Road growth speed",
        "min": 0.02,
        "max": 0.25,
        "step": 0.01,
        "value": 0.09
      },
      {
        "label": "Accessibility spread",
        "min": 0.01,
        "max": 0.23,
        "step": 0.01,
        "value": 0.12
      }
    ],
    "limits": "Local procedural planning rules, fixed synthetic terrain and GPU agent growth. Roads and settlements persist as visible growth history. No real city or land-use forecast."
  }
};
export const mechanisms=[
  {
    "id": "neighbor-separation",
    "name": "Collision separation",
    "category": "Collective motion",
    "primaryDemo": "boids-flocking",
    "governingRules": [
      "Close neighbors contribute inverse-distance repulsion; accumulated avoidance changes velocity before integration."
    ],
    "stateVariables": [
      "position",
      "velocity",
      "neighbor distances"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Separation",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 1.5,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Alignment",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 1.1,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Close pairs spread apart while the larger flock remains mobile."
    ],
    "limits": [
      "Dense spatial cells expose only a bounded neighbor sample."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "boids-flocking",
        "stage": "particle",
        "function": "update",
        "evidence": "separation-=d/(rr+.00008)"
      }
    ],
    "sharedBy": [
      "boids-flocking",
      "predator-prey",
      "nanomachine-construction",
      "swarm-robotics",
      "living-typography",
      "crowd-evacuation"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "velocity-alignment",
    "name": "Velocity alignment",
    "category": "Collective motion",
    "primaryDemo": "boids-flocking",
    "governingRules": [
      "Steer toward the normalized mean local velocity; direction information propagates through nearby agents."
    ],
    "stateVariables": [
      "velocity",
      "neighbor mean velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Alignment",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 1.1,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Cohesion",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 0.8,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Neighbor headings become correlated and form moving flocks."
    ],
    "limits": [
      "Spatial bins inspect a bounded local sample; crowded bins use at most 32 neighbors per cell. The obstacle is a repulsive disk."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "boids-flocking",
        "stage": "particle",
        "function": "update",
        "evidence": "safe(alignment/total)*.3-me.vel.xyz"
      }
    ],
    "sharedBy": [
      "boids-flocking"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 2
  },
  {
    "id": "local-cohesion",
    "name": "Local cohesion",
    "category": "Collective motion",
    "primaryDemo": "boids-flocking",
    "governingRules": [
      "Accelerate toward the local center of mass of sensed agents, balancing separation and alignment."
    ],
    "stateVariables": [
      "position",
      "neighbor centroid"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Cohesion",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 0.8,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Separation",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 1.5,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Small groups collect into coherent moving clusters."
    ],
    "limits": [
      "Spatial bins inspect a bounded local sample; crowded bins use at most 32 neighbors per cell. The obstacle is a repulsive disk."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "boids-flocking",
        "stage": "particle",
        "function": "update",
        "evidence": "cohesion/total-me.pos.xyz"
      }
    ],
    "sharedBy": [
      "boids-flocking"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 0
  },
  {
    "id": "geometric-obstacle-avoidance",
    "name": "Obstacle exclusion steering",
    "category": "Collective motion",
    "primaryDemo": "boids-flocking",
    "governingRules": [
      "A signed distance to an obstacle adds outward steering inside a safety margin."
    ],
    "stateVariables": [
      "position",
      "velocity",
      "obstacle distance"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Obstacle radius",
        "min": 0.02,
        "max": 0.4,
        "step": 0.01,
        "value": 0.16,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Separation",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 1.5,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "The flock divides around a disk and can rejoin downstream."
    ],
    "limits": [
      "Repulsive steering is an approximation to hard contact."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "boids-flocking",
        "stage": "particle",
        "function": "update",
        "evidence": "p.controls.w+.09-od"
      }
    ],
    "sharedBy": [
      "boids-flocking",
      "swarm-robotics",
      "fire-and-smoke",
      "crowd-evacuation",
      "procedural-cities"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 0
  },
  {
    "id": "sph-density-estimation",
    "name": "Compact-kernel density",
    "category": "Fluid mechanics",
    "primaryDemo": "sph-fluid",
    "governingRules": [
      "Sum compact cubic smoothing weights of nearby particles to estimate local density."
    ],
    "stateVariables": [
      "position",
      "smoothing weight",
      "density"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Rest density",
        "min": 0.5,
        "max": 10,
        "step": 0.1,
        "value": 6,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Pressure stiffness",
        "min": 0.05,
        "max": 2,
        "step": 0.05,
        "value": 0.65,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Crowded fluid pockets register greater density than the free surface."
    ],
    "limits": [
      "This is a sampled 2D SPH-style density estimate."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "sph-fluid",
        "stage": "field",
        "function": "evolve",
        "evidence": "density+=depositAt(idx(xy+vec2i(xx,yy))).x*w*w*w"
      }
    ],
    "sharedBy": [
      "sph-fluid"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "compressible-fluid-pressure",
    "name": "Compressible fluid pressure",
    "category": "Fluid mechanics",
    "primaryDemo": "sph-fluid",
    "governingRules": [
      "Positive compression above a rest density produces a pressure acceleration along local pair directions."
    ],
    "stateVariables": [
      "density",
      "rest density",
      "velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Pressure stiffness",
        "min": 0.05,
        "max": 2,
        "step": 0.05,
        "value": 0.65,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Rest density",
        "min": 0.5,
        "max": 10,
        "step": 0.1,
        "value": 6,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Compression pushes crowded fluid outward and produces splashes."
    ],
    "limits": [
      "Weakly compressible 2D SPH-style teaching fluid, bounded neighbor sampling. Density and pressure use dimensionless units; a small fixed timestep limits instability."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "sph-fluid",
        "stage": "particle",
        "function": "update",
        "evidence": "(ownPressure+otherPressure)/(density*otherDensity)*w*w"
      }
    ],
    "sharedBy": [
      "sph-fluid"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "viscous-momentum-exchange",
    "name": "Viscous momentum exchange",
    "category": "Fluid mechanics",
    "primaryDemo": "sph-fluid",
    "governingRules": [
      "Weighted velocity differences transfer momentum locally and damp small-scale shear."
    ],
    "stateVariables": [
      "velocity",
      "neighbor velocity",
      "smoothing weight"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Viscosity",
        "min": 0,
        "max": 5,
        "step": 0.1,
        "value": 1.3,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Pressure stiffness",
        "min": 0.05,
        "max": 2,
        "step": 0.05,
        "value": 0.65,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Nearby fluid particles share motion and high-frequency jitter diminishes."
    ],
    "limits": [
      "Weakly compressible 2D SPH-style teaching fluid, bounded neighbor sampling. Density and pressure use dimensionless units; a small fixed timestep limits instability."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "sph-fluid",
        "stage": "particle",
        "function": "update",
        "evidence": "viscosity+=(q.vel.xyz-me.vel.xyz)*w*w"
      }
    ],
    "sharedBy": [
      "sph-fluid"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 1
  },
  {
    "id": "collective-gravity-mesh",
    "name": "Collective gravitational attraction",
    "category": "Gravitation",
    "primaryDemo": "n-body-gravity",
    "governingRules": [
      "Deposit represented mass to a 16 × 16 mesh and sum softened inverse-square accelerations at field samples."
    ],
    "stateVariables": [
      "position",
      "mass mesh",
      "acceleration"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Gravity",
        "min": 0.05,
        "max": 2,
        "step": 0.05,
        "value": 0.55,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Softening radius",
        "min": 0.03,
        "max": 0.3,
        "step": 0.01,
        "value": 0.12,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Seeded star clusters draw together and develop orbiting streams."
    ],
    "limits": [
      "Projected particle-mesh approximation, not exact all-pairs gravity."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "n-body-gravity",
        "stage": "field",
        "function": "evolve",
        "evidence": "acceleration+=d*m/(d2*sqrt(d2))"
      }
    ],
    "sharedBy": [
      "n-body-gravity",
      "galactic-collisions"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "moving-tidal-potential",
    "name": "Moving tidal potential",
    "category": "Gravitation",
    "primaryDemo": "galactic-collisions",
    "governingRules": [
      "Two analytic gravitational cores move along an encounter trajectory; differential forces stretch their stellar disks."
    ],
    "stateVariables": [
      "position",
      "encounter phase",
      "core positions"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Encounter speed",
        "min": 0.05,
        "max": 0.7,
        "step": 0.01,
        "value": 0.16,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Core attraction",
        "min": 0,
        "max": 1,
        "step": 0.02,
        "value": 0.2,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Inclined disks approach, shear and develop bridges and tidal tails."
    ],
    "limits": [
      "The core trajectory is prescribed rather than solved from full mutual gravity."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "galactic-collisions",
        "stage": "particle",
        "function": "update",
        "evidence": "let center=vec3f(.46*cos(phase),.18*sin(phase),0.)"
      }
    ],
    "sharedBy": [
      "galactic-collisions"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 4
  },
  {
    "id": "induced-dipole-interaction",
    "name": "Anisotropic dipole coupling",
    "category": "Magnetic materials",
    "primaryDemo": "ferrofluid",
    "governingRules": [
      "Pair force depends on the squared alignment between separation and induced magnetic axis, favoring head-to-tail chains."
    ],
    "stateVariables": [
      "position",
      "pole direction",
      "dipole alignment"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Dipole coupling",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.2,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Pole strength",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.2,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Particles preferentially align into field-directed chains."
    ],
    "limits": [
      "Induced-dipole and surface approximation; not full magnetohydrodynamics."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "ferrofluid",
        "stage": "particle",
        "function": "update",
        "evidence": "3.*alignment*alignment-1."
      }
    ],
    "sharedBy": [
      "ferrofluid"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "normal-field-instability",
    "name": "Finite-wavelength surface instability",
    "category": "Magnetic materials",
    "primaryDemo": "ferrofluid",
    "governingRules": [
      "A destabilizing Laplacian competes with biharmonic surface tension and cubic saturation to select bounded surface peaks."
    ],
    "stateVariables": [
      "surface height",
      "Laplacian",
      "biharmonic curvature",
      "pole envelope"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Pole strength",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.2,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Dipole coupling",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.2,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Seeded surface noise grows into separated peaks near the pole."
    ],
    "limits": [
      "Swift–Hohenberg-like morphology, not a calibrated ferrofluid constitutive model."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "ferrofluid",
        "stage": "field",
        "function": "evolve",
        "evidence": "let derivative=(instability-.16)*f.x-.8*lap-bilap-f.x*f.x*f.x"
      }
    ],
    "sharedBy": [
      "ferrofluid"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "linear-velocity-drag",
    "name": "Velocity-proportional drag",
    "category": "Accretion",
    "primaryDemo": "planet-formation",
    "governingRules": [
      "Exponential velocity damping removes orbital kinetic energy without directly deleting represented mass."
    ],
    "stateVariables": [
      "velocity",
      "drag coefficient",
      "mass"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Gas drag",
        "min": 0,
        "max": 0.5,
        "step": 0.01,
        "value": 0.025,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Stellar gravity",
        "min": 0.03,
        "max": 0.5,
        "step": 0.01,
        "value": 0.13,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Dust orbits dissipate and encounters become easier to capture."
    ],
    "limits": [
      "Drag is an external energy sink."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "planet-formation",
        "stage": "particle",
        "function": "update",
        "evidence": "exp(-p.controls.z*p.dt)"
      }
    ],
    "sharedBy": [
      "planet-formation",
      "n-body-gravity",
      "ferrofluid",
      "particle-life",
      "particle-tornadoes"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 0
  },
  {
    "id": "hydraulic-sediment-exchange",
    "name": "Hydraulic sediment exchange",
    "category": "Geophysics",
    "primaryDemo": "sand-and-erosion",
    "governingRules": [
      "Slope and flow speed define sediment capacity; a parcel erodes when below capacity and deposits when above it."
    ],
    "stateVariables": [
      "terrain slope",
      "water velocity",
      "carried sediment"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Erosion rate",
        "min": 0,
        "max": 0.7,
        "step": 0.01,
        "value": 0.18,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Sediment deposition",
        "min": 0,
        "max": 0.8,
        "step": 0.01,
        "value": 0.25,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Steep active channels lose sediment while slower regions accumulate it."
    ],
    "limits": [
      "Height-field parcel model; field and parcel mass are approximate."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "sand-and-erosion",
        "stage": "particle",
        "function": "update",
        "evidence": "let capacity=slope*length(velocity)*30."
      }
    ],
    "sharedBy": [
      "sand-and-erosion"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 2
  },
  {
    "id": "talus-avalanching",
    "name": "Talus-limited avalanching",
    "category": "Geophysics",
    "primaryDemo": "sand-and-erosion",
    "governingRules": [
      "Neighbor height differences exceeding a talus threshold exchange material downhill until slopes relax."
    ],
    "stateVariables": [
      "terrain height",
      "neighbor height difference",
      "talus threshold"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Talus angle",
        "min": 0.005,
        "max": 0.15,
        "step": 0.005,
        "value": 0.02,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Avalanche rate",
        "min": 0,
        "max": 0.25,
        "step": 0.01,
        "value": 0.1,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Oversteep terrain slumps into smoother slopes."
    ],
    "limits": [
      "Height-field hydraulic erosion plus granular talus relaxation; particles are water/sediment parcels. A dimensionless cellular terrain approximation, not discrete grain contacts."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "sand-and-erosion",
        "stage": "field",
        "function": "evolve",
        "evidence": "max(abs(diffs)-p.controls.w,vec4f(0.))"
      }
    ],
    "sharedBy": [
      "sand-and-erosion"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 4
  },
  {
    "id": "downhill-parcel-transport",
    "name": "Downhill parcel transport",
    "category": "Geophysics",
    "primaryDemo": "sand-and-erosion",
    "governingRules": [
      "Water parcels accelerate down a sampled terrain gradient while retaining damped momentum."
    ],
    "stateVariables": [
      "position",
      "terrain gradient",
      "water velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Water flux",
        "min": 0.05,
        "max": 2,
        "step": 0.05,
        "value": 0.65,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Erosion rate",
        "min": 0,
        "max": 0.7,
        "step": 0.01,
        "value": 0.18,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Rain parcels collect into slope-directed runoff paths."
    ],
    "limits": [
      "Height-field hydraulic erosion plus granular talus relaxation; particles are water/sediment parcels. A dimensionless cellular terrain approximation, not discrete grain contacts."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "sand-and-erosion",
        "stage": "particle",
        "function": "update",
        "evidence": "velocity=me.vel.xy*.96-grad*p.controls.x*3."
      }
    ],
    "sharedBy": [
      "sand-and-erosion"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "fuel-heat-ignition",
    "name": "Fuel-to-heat ignition",
    "category": "Thermal flow",
    "primaryDemo": "fire-and-smoke",
    "governingRules": [
      "Ignited particles consume a finite fuel state and convert it into bounded temperature."
    ],
    "stateVariables": [
      "temperature",
      "fuel",
      "ignition region"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Fuel burn",
        "min": 0.1,
        "max": 3,
        "step": 0.1,
        "value": 1,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Cooling",
        "min": 0.03,
        "max": 1.2,
        "step": 0.03,
        "value": 0.25,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Fuel-rich source particles brighten, then cool into smoke."
    ],
    "limits": [
      "No detailed chemical kinetics or combustion conservation law."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "fire-and-smoke",
        "stage": "particle",
        "function": "update",
        "evidence": "heat+p.dt*p.controls.w*3."
      }
    ],
    "sharedBy": [
      "fire-and-smoke"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 2
  },
  {
    "id": "thermal-buoyancy",
    "name": "Temperature-driven buoyancy",
    "category": "Thermal flow",
    "primaryDemo": "fire-and-smoke",
    "governingRules": [
      "Temperature contributes upward acceleration; cooling therefore changes the plume motion as well as its appearance."
    ],
    "stateVariables": [
      "temperature",
      "vertical velocity",
      "position"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Buoyancy",
        "min": 0.1,
        "max": 3,
        "step": 0.1,
        "value": 1.3,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Cooling",
        "min": 0.03,
        "max": 1.2,
        "step": 0.03,
        "value": 0.25,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Hot plumes rise faster than their cooler smoke."
    ],
    "limits": [
      "Lagrangian buoyant tracer approximation with analytic curl-like turbulence, local temperature deposition and cooling; not a combustion chemistry solver."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "fire-and-smoke",
        "stage": "particle",
        "function": "update",
        "evidence": "heat*p.controls.x+.05"
      }
    ],
    "sharedBy": [
      "fire-and-smoke"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 2
  },
  {
    "id": "analytic-curl-forcing",
    "name": "Curl-like turbulent forcing",
    "category": "Thermal flow",
    "primaryDemo": "fire-and-smoke",
    "governingRules": [
      "Spatial sinusoidal components add a curl-like forcing that rolls and breaks up an advected plume."
    ],
    "stateVariables": [
      "position",
      "time",
      "velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Curl turbulence",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Buoyancy",
        "min": 0.1,
        "max": 3,
        "step": 0.1,
        "value": 1.3,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "The rising plume develops rolling, irregular eddies."
    ],
    "limits": [
      "Analytic forcing; turbulence is not resolved from Navier–Stokes."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "fire-and-smoke",
        "stage": "particle",
        "function": "update",
        "evidence": "let acceleration=curl*p.controls.y*.12"
      }
    ],
    "sharedBy": [
      "fire-and-smoke"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "first-order-state-decay",
    "name": "State residence and decay",
    "category": "Transport networks",
    "primaryDemo": "slime-mold",
    "governingRules": [
      "Existing scalar state decays proportionally to its concentration; old traces fade unless deposition replaces them."
    ],
    "stateVariables": [
      "field concentration",
      "decay rate"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Evaporation",
        "min": 0.001,
        "max": 0.08,
        "step": 0.001,
        "value": 0.012,
        "index": 4,
        "role": "Primary experiment axis"
      },
      {
        "label": "Deposit rate",
        "min": 0.005,
        "max": 0.15,
        "step": 0.005,
        "value": 0.045,
        "index": 5,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Unused trail segments disappear and recent paths dominate."
    ],
    "limits": [
      "This shared operator is counted once even when applied to a different signal."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "slime-mold",
        "stage": "field",
        "function": "evolve",
        "evidence": "p.extra.x*f.x"
      }
    ],
    "sharedBy": [
      "slime-mold",
      "ant-colonies",
      "immune-system-agents",
      "swarm-robotics"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 4,
    "recipeContext": 5
  },
  {
    "id": "electric-field-acceleration",
    "name": "Charge-selective electric drift",
    "category": "Charged matter",
    "primaryDemo": "electric-plasma",
    "governingRules": [
      "An applied electric field accelerates opposite charge species in opposite directions."
    ],
    "stateVariables": [
      "charge sign",
      "velocity",
      "electric field"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Electric field",
        "min": -2,
        "max": 2,
        "step": 0.05,
        "value": 0.25,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Initial positive fraction",
        "min": 0.05,
        "max": 0.95,
        "step": 0.05,
        "value": 0.5,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Positive and negative tracers drift in opposing directions."
    ],
    "limits": [
      "Dimensionless applied field, not a self-consistent Maxwell solve."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "electric-plasma",
        "stage": "particle",
        "function": "update",
        "evidence": "p.controls.x*charge"
      }
    ],
    "sharedBy": [
      "electric-plasma"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 4
  },
  {
    "id": "local-coulomb-coupling",
    "name": "Local electrostatic interaction",
    "category": "Charged matter",
    "primaryDemo": "electric-plasma",
    "governingRules": [
      "Softened charge-product pair forces repel equal signs and attract opposite signs inside a finite interaction radius."
    ],
    "stateVariables": [
      "position",
      "charge sign",
      "pair separation"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Coulomb coupling",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.45,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Electric field",
        "min": -2,
        "max": 2,
        "step": 0.05,
        "value": 0.25,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Charge-dependent clumps and filaments reorganize the stream."
    ],
    "limits": [
      "Long-range electrostatics is truncated to local neighbors."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "electric-plasma",
        "stage": "particle",
        "function": "update",
        "evidence": "charge*otherCharge*p.controls.z"
      }
    ],
    "sharedBy": [
      "electric-plasma"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 0
  },
  {
    "id": "magnetic-boris-rotation",
    "name": "Magnetic Lorentz rotation",
    "category": "Charged matter",
    "primaryDemo": "electric-plasma",
    "governingRules": [
      "A Boris-style rotation changes velocity direction in a magnetic field while avoiding the magnetic energy growth of forward Euler."
    ],
    "stateVariables": [
      "charge sign",
      "velocity",
      "magnetic field"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Magnetic field",
        "min": -5,
        "max": 5,
        "step": 0.1,
        "value": 1.4,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Electric field",
        "min": -2,
        "max": 2,
        "step": 0.05,
        "value": 0.25,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Counter-rotating charge trajectories bend around the field axis."
    ],
    "limits": [
      "Electric and collision terms can still change total kinetic energy."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "electric-plasma",
        "stage": "particle",
        "function": "update",
        "evidence": "v+=cross(v+cross(v,t),s)"
      }
    ],
    "sharedBy": [
      "electric-plasma"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "conservative-pair-accretion",
    "name": "Pairwise mass and momentum accretion",
    "category": "Accretion",
    "primaryDemo": "planet-formation",
    "governingRules": [
      "Mutual-nearest pairs merge through a shared snapshot decision; one slot receives summed mass and mass-weighted velocity while the other becomes vacant."
    ],
    "stateVariables": [
      "mass",
      "velocity",
      "mutual partner index"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Collision probability",
        "min": 0,
        "max": 1,
        "step": 0.05,
        "value": 0.45,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Gas drag",
        "min": 0,
        "max": 0.5,
        "step": 0.01,
        "value": 0.025,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Many small bodies coalesce into fewer heavier planetesimals."
    ],
    "limits": [
      "Matching conserves represented mass; orbital energy is deliberately dissipated."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "planet-formation",
        "stage": "particle",
        "function": "update",
        "evidence": "partner(selected,other)==i"
      }
    ],
    "sharedBy": [
      "planet-formation"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 2
  },
  {
    "id": "semi-lagrangian-advection",
    "name": "Semi-Lagrangian field transport",
    "category": "Fluid mechanics",
    "primaryDemo": "ocean-currents",
    "governingRules": [
      "Trace a velocity sample backward and read its upstream value to transport the flow field."
    ],
    "stateVariables": [
      "velocity field",
      "backtraced lattice location"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Current speed",
        "min": 0.02,
        "max": 1,
        "step": 0.02,
        "value": 0.35,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Viscosity",
        "min": 0.01,
        "max": 0.24,
        "step": 0.01,
        "value": 0.1,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Flow structure is carried downstream instead of only diffusing in place."
    ],
    "limits": [
      "Nearest-cell backtracing is low-order and numerically diffusive."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "ocean-currents",
        "stage": "field",
        "function": "evolve",
        "evidence": "let back=xy-vec2i(round(f.xy*p.dt*64.))"
      }
    ],
    "sharedBy": [
      "ocean-currents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 2
  },
  {
    "id": "pressure-projection",
    "name": "Pressure relaxation and projection",
    "category": "Fluid mechanics",
    "primaryDemo": "ocean-currents",
    "governingRules": [
      "Estimate divergence, relax a pressure field, then subtract its gradient from the velocity update."
    ],
    "stateVariables": [
      "velocity",
      "divergence",
      "pressure"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Viscosity",
        "min": 0.01,
        "max": 0.24,
        "step": 0.01,
        "value": 0.1,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Current speed",
        "min": 0.02,
        "max": 1,
        "step": 0.02,
        "value": 0.35,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Pressure correction opposes local compression around an island."
    ],
    "limits": [
      "One relaxation sweep per step leaves approximate incompressibility."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "ocean-currents",
        "stage": "field",
        "function": "evolve",
        "evidence": "let pressureGradient=vec2f(e.z-w.z,n.z-s.z)*.5"
      }
    ],
    "sharedBy": [
      "ocean-currents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 0
  },
  {
    "id": "alternating-obstacle-wake",
    "name": "Alternating obstacle wake",
    "category": "Fluid mechanics",
    "primaryDemo": "ocean-currents",
    "governingRules": [
      "A moving island and downstream alternating transverse forcing create a wake with successive sign reversals."
    ],
    "stateVariables": [
      "obstacle center",
      "time",
      "downstream velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Vorticity",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.7,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Obstacle motion",
        "min": 0,
        "max": 0.5,
        "step": 0.02,
        "value": 0.14,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Tracers form an alternating wake and shear bands downstream."
    ],
    "limits": [
      "The wake has analytic forcing rather than a fully emergent vortex street."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "ocean-currents",
        "stage": "field",
        "function": "evolve",
        "evidence": "let alternate=sin(wake*19.-p.time*3.)"
      }
    ],
    "sharedBy": [
      "ocean-currents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 4
  },
  {
    "id": "lennard-jones-pairs",
    "name": "Lennard–Jones-like pair potential",
    "category": "Statistical mechanics",
    "primaryDemo": "molecular-dynamics",
    "governingRules": [
      "A steep short-range repulsive term competes with a weaker attractive tail inside a cutoff."
    ],
    "stateVariables": [
      "position",
      "collision diameter",
      "pair force"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Attraction epsilon",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.8,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Collision diameter",
        "min": 0.006,
        "max": 0.025,
        "step": 0.001,
        "value": 0.012,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Particles form an interacting gas, liquid-like clusters or condensed structures."
    ],
    "limits": [
      "Softened and capped forces; reduced dimensionless units."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "molecular-dynamics",
        "stage": "particle",
        "function": "update",
        "evidence": "2.*r6*r6-r6"
      }
    ],
    "sharedBy": [
      "molecular-dynamics"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 2
  },
  {
    "id": "kinetic-thermostat",
    "name": "Kinetic temperature feedback",
    "category": "Statistical mechanics",
    "primaryDemo": "molecular-dynamics",
    "governingRules": [
      "Compare kinetic energy with a target temperature; feedback and weak stochastic forcing add or remove motion."
    ],
    "stateVariables": [
      "kinetic energy",
      "target temperature",
      "velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Temperature",
        "min": 0.01,
        "max": 1,
        "step": 0.01,
        "value": 0.16,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Thermostat strength",
        "min": 0,
        "max": 3,
        "step": 0.05,
        "value": 0.65,
        "index": 3,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Hotter settings sustain greater kinetic agitation; colder settings allow condensation."
    ],
    "limits": [
      "A pedagogical feedback thermostat rather than a thermodynamic ensemble guarantee."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "molecular-dynamics",
        "stage": "particle",
        "function": "update",
        "evidence": "p.controls.x-kinetic"
      }
    ],
    "sharedBy": [
      "molecular-dynamics"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 3
  },
  {
    "id": "axial-vortex-swirl",
    "name": "Axial swirl entrainment",
    "category": "Vortex dynamics",
    "primaryDemo": "particle-tornadoes",
    "governingRules": [
      "Tangential velocity targets strengthen toward the vortex axis and entrain particles into rotating motion."
    ],
    "stateVariables": [
      "radial position",
      "tangential velocity",
      "swirl"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Swirl",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.5,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Dissipation",
        "min": 0.02,
        "max": 1,
        "step": 0.02,
        "value": 0.18,
        "index": 3,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Debris winds into a coherent rotating funnel."
    ],
    "limits": [
      "Kinematic vortex forcing, not atmospheric CFD."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "particle-tornadoes",
        "stage": "particle",
        "function": "update",
        "evidence": "p.controls.x*.25/(rr+.18)"
      }
    ],
    "sharedBy": [
      "particle-tornadoes"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 3
  },
  {
    "id": "funnel-pressure-confinement",
    "name": "Height-dependent funnel confinement",
    "category": "Vortex dynamics",
    "primaryDemo": "particle-tornadoes",
    "governingRules": [
      "A pressure-gradient-inspired force drives each height toward a different preferred radius."
    ],
    "stateVariables": [
      "height",
      "radius",
      "target radius",
      "velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Pressure gradient",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.1,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Swirl",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.5,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "The lower vortex narrows while its upper section flares outward."
    ],
    "limits": [
      "Kinematic pressure-gradient-inspired vortex model in dimensionless units. The funnel is a particle flow, not a weather forecast or atmospheric CFD simulation."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "particle-tornadoes",
        "stage": "particle",
        "function": "update",
        "evidence": "let targetRadius=.07+height*height*.4"
      }
    ],
    "sharedBy": [
      "particle-tornadoes"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "centrifugal-drift",
    "name": "Centrifugal drift competition",
    "category": "Vortex dynamics",
    "primaryDemo": "particle-tornadoes",
    "governingRules": [
      "Outward speed-squared radial drift competes with centripetal curvature and pressure confinement."
    ],
    "stateVariables": [
      "tangential speed",
      "radius",
      "radial acceleration"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Swirl",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.5,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Pressure gradient",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.1,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Fast debris resists collapse into the axis and occupies broader rings."
    ],
    "limits": [
      "Bounded illustrative inertial terms, not a separate resolved rotating fluid frame."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "particle-tornadoes",
        "stage": "particle",
        "function": "update",
        "evidence": "let centrifugal=n*min(dot(me.vel.xz,me.vel.xz)/rr,.8)*.12"
      }
    ],
    "sharedBy": [
      "particle-tornadoes"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "vortex-updraft-recirculation",
    "name": "Vortex updraft and recirculation",
    "category": "Vortex dynamics",
    "primaryDemo": "particle-tornadoes",
    "governingRules": [
      "A height-dependent updraft lifts tracers; particles leaving the top re-enter near the base."
    ],
    "stateVariables": [
      "height",
      "vertical velocity",
      "reinjection position"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Updraft",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.65,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Dissipation",
        "min": 0.02,
        "max": 1,
        "step": 0.02,
        "value": 0.18,
        "index": 3,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Debris repeatedly rises through the funnel and is replenished below."
    ],
    "limits": [
      "Open tracer circulation; reinjection is a source boundary."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "particle-tornadoes",
        "stage": "particle",
        "function": "update",
        "evidence": "p.controls.z*(1.-height*.35)"
      }
    ],
    "sharedBy": [
      "particle-tornadoes"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 3
  },
  {
    "id": "satellite-vortex-forcing",
    "name": "Satellite-vortex forcing",
    "category": "Vortex dynamics",
    "primaryDemo": "particle-tornadoes",
    "governingRules": [
      "Moving secondary vortex centers add localized rotational forcing to the main funnel."
    ],
    "stateVariables": [
      "satellite positions",
      "time",
      "radial velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Secondary vortices",
        "min": 0,
        "max": 3,
        "step": 1,
        "value": 2,
        "index": 4,
        "role": "Primary experiment axis"
      },
      {
        "label": "Swirl",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "value": 1.5,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Additional rotating substructures perturb the main funnel."
    ],
    "limits": [
      "Prescribed satellite trajectories, not interacting vortex dynamics solved from fluid equations."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/physics.js",
        "modeId": "particle-tornadoes",
        "stage": "particle",
        "function": "update",
        "evidence": "let satellite=vec2f(cos(angle),sin(angle))*.4"
      }
    ],
    "sharedBy": [
      "particle-tornadoes"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 4,
    "recipeContext": 0
  },
  {
    "id": "scalar-field-diffusion",
    "name": "Concentration diffusion",
    "category": "Transport networks",
    "primaryDemo": "slime-mold",
    "governingRules": [
      "A local Laplacian transfers scalar concentration between adjacent lattice cells."
    ],
    "stateVariables": [
      "scalar field",
      "Laplacian",
      "diffusivity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Trail diffusion",
        "min": 0.01,
        "max": 0.24,
        "step": 0.01,
        "value": 0.18,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Evaporation",
        "min": 0.001,
        "max": 0.08,
        "step": 0.001,
        "value": 0.012,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Sharp trails broaden and nearby concentrations connect."
    ],
    "limits": [
      "Shared stencil counted once, including when used in other scientific fields."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "slime-mold",
        "stage": "field",
        "function": "evolve",
        "evidence": "p.controls.w*lap"
      }
    ],
    "sharedBy": [
      "slime-mold",
      "reaction-diffusion",
      "ant-colonies",
      "artificial-life",
      "ecosystem-food-web",
      "swarm-robotics",
      "immune-system-agents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 4
  },
  {
    "id": "agent-trail-deposition",
    "name": "Agent trail deposition",
    "category": "Transport networks",
    "primaryDemo": "slime-mold",
    "governingRules": [
      "Agents add localized concentration to a persistent field which future agents can sense."
    ],
    "stateVariables": [
      "agent position",
      "deposited concentration",
      "trail field"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Deposit rate",
        "min": 0.005,
        "max": 0.15,
        "step": 0.005,
        "value": 0.045,
        "index": 5,
        "role": "Primary experiment axis"
      },
      {
        "label": "Sensor reach",
        "min": 0.015,
        "max": 0.15,
        "step": 0.005,
        "value": 0.065,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Frequently visited paths accumulate brighter persistent trails."
    ],
    "limits": [
      "Deposition by itself is not proof of network optimization."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "slime-mold",
        "stage": "field",
        "function": "evolve",
        "evidence": "p.extra.y*depositAt(k).x"
      }
    ],
    "sharedBy": [
      "slime-mold",
      "ant-colonies",
      "mycelium-networks"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 5,
    "recipeContext": 0
  },
  {
    "id": "chemosensory-steering",
    "name": "Field-following sensory steering",
    "category": "Transport networks",
    "primaryDemo": "slime-mold",
    "governingRules": [
      "Forward and lateral field probes compare concentrations and turn an agent toward a favorable local gradient."
    ],
    "stateVariables": [
      "heading",
      "sensor samples",
      "field concentration"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Sensor reach",
        "min": 0.015,
        "max": 0.15,
        "step": 0.005,
        "value": 0.065,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Turning speed",
        "min": 0.5,
        "max": 14,
        "step": 0.5,
        "value": 6,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Agent motion becomes correlated with the trails it senses."
    ],
    "limits": [
      "Finite sensors approximate field taxis."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "slime-mold",
        "stage": "particle",
        "function": "update",
        "evidence": "if(front<max(left,right))"
      }
    ],
    "sharedBy": [
      "slime-mold",
      "artificial-life",
      "ant-colonies",
      "mycelium-networks",
      "immune-system-agents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 2
  },
  {
    "id": "gray-scott-autocatalysis",
    "name": "Gray–Scott autocatalysis",
    "category": "Chemical patterns",
    "primaryDemo": "reaction-diffusion",
    "governingRules": [
      "Autocatalyst V consumes reactant U through U·V²; feed, removal and unequal diffusion compete with this nonlinear conversion."
    ],
    "stateVariables": [
      "reactant U",
      "autocatalyst V",
      "reaction rate"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Feed rate",
        "min": 0.01,
        "max": 0.09,
        "step": 0.001,
        "value": 0.036,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Kill rate",
        "min": 0.03,
        "max": 0.075,
        "step": 0.001,
        "value": 0.062,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Localized spots, fronts or labyrinths grow out of seeded chemical patches."
    ],
    "limits": [
      "Two-field educational chemistry; not a calibrated reaction system."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "reaction-diffusion",
        "stage": "field",
        "function": "evolve",
        "evidence": "let reaction=f.x*f.y*f.y"
      }
    ],
    "sharedBy": [
      "reaction-diffusion"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "renewable-resource-reservoir",
    "name": "Renewable resource reservoir",
    "category": "Evolutionary toys",
    "primaryDemo": "artificial-life",
    "governingRules": [
      "A depleted resource grows back toward a carrying concentration under a spatial supply field."
    ],
    "stateVariables": [
      "resource concentration",
      "supply",
      "consumption deposits"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Resource renewal",
        "min": 0.05,
        "max": 3,
        "step": 0.05,
        "value": 1,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Metabolism",
        "min": 0.05,
        "max": 1.5,
        "step": 0.025,
        "value": 0.32,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Productive patches recover after foraging and can support another generation."
    ],
    "limits": [
      "External replenishment is explicitly a source of matter/energy."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "artificial-life",
        "stage": "field",
        "function": "evolve",
        "evidence": "p.controls.x*light*(1.-f.x)"
      }
    ],
    "sharedBy": [
      "artificial-life",
      "ant-colonies",
      "mycelium-networks",
      "predator-prey",
      "ecosystem-food-web"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "foraging-role-switch",
    "name": "Foraging pickup and home return",
    "category": "Collective foraging",
    "primaryDemo": "ant-colonies",
    "governingRules": [
      "Food contact switches a searching ant to a carrying role; reaching the nest clears its load and records a delivery."
    ],
    "stateVariables": [
      "foraging role",
      "food field",
      "nest distance",
      "delivered units"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Ant speed",
        "min": 0.03,
        "max": 0.26,
        "step": 0.01,
        "value": 0.18,
        "index": 4,
        "role": "Primary experiment axis"
      },
      {
        "label": "Food distance",
        "min": 0.25,
        "max": 0.83,
        "step": 0.01,
        "value": 0.65,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Food-bearing agents return home while successful routes receive a different pheromone channel."
    ],
    "limits": [
      "Travel time must be allowed before claiming a completed food route."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "ant-colonies",
        "stage": "particle",
        "function": "update",
        "evidence": "if(!carrying&&field.z>.2)"
      }
    ],
    "sharedBy": [
      "ant-colonies"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 4,
    "recipeContext": 0
  },
  {
    "id": "nonreciprocal-species-coupling",
    "name": "Nonreciprocal species coupling",
    "category": "Multi-species interactions",
    "primaryDemo": "particle-life",
    "governingRules": [
      "A signed species matrix gives different force coefficients to forward, reverse and same-species encounters."
    ],
    "stateVariables": [
      "species identity",
      "relative position",
      "signed interaction matrix"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Cyclic attraction",
        "min": -1,
        "max": 1,
        "step": 0.05,
        "value": 0.75,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Reverse coupling",
        "min": -1,
        "max": 1,
        "step": 0.05,
        "value": 0.6,
        "index": 5,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Asymmetric pursuit and repulsion organize moving multi-species colonies."
    ],
    "limits": [
      "The generated four-species matrix is compact; it is not unrestricted pairwise biology."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "particle-life",
        "stage": "particle",
        "function": "update",
        "evidence": "coefficient=-p.controls.w*p.extra.y"
      }
    ],
    "sharedBy": [
      "particle-life"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 5
  },
  {
    "id": "diffusion-limited-attachment",
    "name": "Diffusion-limited irreversible attachment",
    "category": "Aggregation",
    "primaryDemo": "crystal-growth",
    "governingRules": [
      "Mobile walkers become stationary when they encounter an occupied crystal neighborhood and pass an adhesion test."
    ],
    "stateVariables": [
      "walker position",
      "occupancy field",
      "attached state"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Adhesion",
        "min": 0.05,
        "max": 1,
        "step": 0.05,
        "value": 0.85,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Supersaturation",
        "min": 0.1,
        "max": 3,
        "step": 0.1,
        "value": 1.2,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "A seed gains a connected rough crystal interface as diffusing walkers attach."
    ],
    "limits": [
      "128² lattice occupancy and finite walker supply affect morphology."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "crystal-growth",
        "stage": "particle",
        "function": "update",
        "evidence": "if(crystal>.5&&rand(i*79u+5u)"
      }
    ],
    "sharedBy": [
      "crystal-growth"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "sixfold-adhesion-anisotropy",
    "name": "Sixfold attachment anisotropy",
    "category": "Aggregation",
    "primaryDemo": "crystal-growth",
    "governingRules": [
      "Angular dependence modulates attachment probability with six preferred directions."
    ],
    "stateVariables": [
      "polar angle",
      "adhesion probability",
      "occupied crystal"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Sixfold anisotropy",
        "min": 0,
        "max": 1,
        "step": 0.05,
        "value": 0.8,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Temperature",
        "min": 0.05,
        "max": 1,
        "step": 0.05,
        "value": 0.3,
        "index": 3,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Crystal growth favors a sixfold branching morphology."
    ],
    "limits": [
      "A directional adhesion toy rather than a molecular lattice model."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "crystal-growth",
        "stage": "particle",
        "function": "update",
        "evidence": "pow(abs(cos(angle*3.)),4.)"
      }
    ],
    "sharedBy": [
      "crystal-growth"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 3
  },
  {
    "id": "hyphal-lineage-branching",
    "name": "Hyphal lineage branching",
    "category": "Transport networks",
    "primaryDemo": "mycelium-networks",
    "governingRules": [
      "Dormant tips inherit a nearby growth position and a perturbed heading from a mature parent in an explicit branching lineage."
    ],
    "stateVariables": [
      "tip state",
      "parent index",
      "growth age",
      "heading"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Branch rate",
        "min": 0.01,
        "max": 1,
        "step": 0.01,
        "value": 0.24,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Tip growth speed",
        "min": 0.015,
        "max": 0.2,
        "step": 0.005,
        "value": 0.085,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "The active growth front branches into additional nutrient-seeking tips."
    ],
    "limits": [
      "A fixed-capacity lineage pool approximates topological growth."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "mycelium-networks",
        "stage": "particle",
        "function": "update",
        "evidence": "let parent=src[(i/2u)%p.count]"
      }
    ],
    "sharedBy": [
      "mycelium-networks"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "productive-edge-reinforcement",
    "name": "Productive edge reinforcement",
    "category": "Transport networks",
    "primaryDemo": "mycelium-networks",
    "governingRules": [
      "Nutrient-returning tips add an extra structural reinforcement channel along productive transport paths."
    ],
    "stateVariables": [
      "nutrient load",
      "returning state",
      "hyphal density",
      "reinforcement"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Reinforcement",
        "min": 0.02,
        "max": 0.5,
        "step": 0.01,
        "value": 0.18,
        "index": 5,
        "role": "Primary experiment axis"
      },
      {
        "label": "Weak-edge pruning",
        "min": 0.0001,
        "max": 0.025,
        "step": 0.0001,
        "value": 0.002,
        "index": 3,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Food-delivering paths become more persistent than unused growth."
    ],
    "limits": [
      "Field reinforcement represents edge strength without an explicit graph solver."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "mycelium-networks",
        "stage": "field",
        "function": "evolve",
        "evidence": "d.y*p.extra.y"
      }
    ],
    "sharedBy": [
      "mycelium-networks"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 5,
    "recipeContext": 3
  },
  {
    "id": "reward-protected-pruning",
    "name": "Reward-protected edge pruning",
    "category": "Transport networks",
    "primaryDemo": "mycelium-networks",
    "governingRules": [
      "Weak edges lose density quickly while the same pruning law is suppressed where reinforcement has accumulated."
    ],
    "stateVariables": [
      "edge density",
      "reinforcement",
      "pruning rate"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Weak-edge pruning",
        "min": 0.0001,
        "max": 0.025,
        "step": 0.0001,
        "value": 0.002,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Reinforcement",
        "min": 0.02,
        "max": 0.5,
        "step": 0.01,
        "value": 0.18,
        "index": 5,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Unproductive filaments fade while successful routes survive."
    ],
    "limits": [
      "Pruning is a local nonlinear field rule."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "mycelium-networks",
        "stage": "field",
        "function": "evolve",
        "evidence": "p.controls.w*f.x/(1.+reward*5.)"
      }
    ],
    "sharedBy": [
      "mycelium-networks"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 5
  },
  {
    "id": "boundary-potential-relaxation",
    "name": "Boundary-driven potential relaxation",
    "category": "Electrical growth",
    "primaryDemo": "lightning-propagation",
    "governingRules": [
      "A Jacobi stencil relaxes potential between charged source and grounded boundary, with existing channels held conductive."
    ],
    "stateVariables": [
      "potential field",
      "conductive occupancy",
      "electrode boundary"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Dielectric exponent",
        "min": 0.3,
        "max": 4,
        "step": 0.1,
        "value": 1.5,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Applied voltage",
        "min": 0.2,
        "max": 3,
        "step": 0.05,
        "value": 1.4,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "The potential field changes as conductive channels advance."
    ],
    "limits": [
      "One sweep per frame does not solve an exact equilibrium field."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "lightning-propagation",
        "stage": "field",
        "function": "evolve",
        "evidence": "(west.y+east.y+south.y+north.y)*.25"
      }
    ],
    "sharedBy": [
      "lightning-propagation"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "dielectric-leader-selection",
    "name": "Potential-weighted leader selection",
    "category": "Electrical growth",
    "primaryDemo": "lightning-propagation",
    "governingRules": [
      "Conductive parents select growth directions with probability weighted by potential drop and electrode attraction."
    ],
    "stateVariables": [
      "conductive parent",
      "potential drop",
      "growth probability"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Applied voltage",
        "min": 0.2,
        "max": 3,
        "step": 0.05,
        "value": 1.4,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Growth probability",
        "min": 0.01,
        "max": 0.8,
        "step": 0.01,
        "value": 0.3,
        "index": 3,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "A connected electrical leader advances toward the ground electrode."
    ],
    "limits": [
      "A stochastic directed lattice approximation to dielectric breakdown."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "lightning-propagation",
        "stage": "field",
        "function": "evolve",
        "evidence": "let weight=pow(drop,p.controls.y)"
      }
    ],
    "sharedBy": [
      "lightning-propagation"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 3
  },
  {
    "id": "sparse-channel-forking",
    "name": "Sparse conductive-channel forking",
    "category": "Electrical growth",
    "primaryDemo": "lightning-propagation",
    "governingRules": [
      "A bounded secondary-child test creates occasional extra branches without activating every neighboring cell."
    ],
    "stateVariables": [
      "parent identity",
      "fork selection",
      "conductive occupancy"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Branching disorder",
        "min": 0,
        "max": 1,
        "step": 0.05,
        "value": 0.55,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Ground electrode X",
        "min": -0.8,
        "max": 0.8,
        "step": 0.05,
        "value": 0.25,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Thin connected leaders divide into sparse branching arcs."
    ],
    "limits": [
      "Seeded graph growth; channel widths are not physically resolved."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "lightning-propagation",
        "stage": "field",
        "function": "evolve",
        "evidence": "p.controls.z*.14"
      }
    ],
    "sharedBy": [
      "lightning-propagation"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 4
  },
  {
    "id": "orthogonal-road-extension",
    "name": "Local orthogonal road extension",
    "category": "Procedural art",
    "primaryDemo": "procedural-cities",
    "governingRules": [
      "Surveyors retain a heading between intersections and make local orthogonal branch choices while avoiding unsuitable terrain."
    ],
    "stateVariables": [
      "survey position",
      "heading",
      "intersection distance",
      "terrain"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Intersection branching",
        "min": 0,
        "max": 1,
        "step": 0.05,
        "value": 0.45,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Road growth speed",
        "min": 0.02,
        "max": 0.25,
        "step": 0.01,
        "value": 0.09,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Persistent road segments branch from settlement hubs."
    ],
    "limits": [
      "Procedural local constraints, not an optimal urban road solver."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "procedural-cities",
        "stage": "particle",
        "function": "update",
        "evidence": "let perpendicular=vec2f(-direction.y,direction.x)*turn"
      }
    ],
    "sharedBy": [
      "procedural-cities"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 4
  },
  {
    "id": "road-conducted-accessibility",
    "name": "Road-conducted accessibility",
    "category": "Procedural art",
    "primaryDemo": "procedural-cities",
    "governingRules": [
      "Infrastructure changes the conductivity of a spreading accessibility field, coupling travel access to built roads."
    ],
    "stateVariables": [
      "road density",
      "accessibility",
      "spatial conductivity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Accessibility spread",
        "min": 0.01,
        "max": 0.23,
        "step": 0.01,
        "value": 0.12,
        "index": 5,
        "role": "Primary experiment axis"
      },
      {
        "label": "Terrain tolerance",
        "min": 0.1,
        "max": 1,
        "step": 0.05,
        "value": 0.55,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Accessibility spreads farther along connected infrastructure."
    ],
    "limits": [
      "A scalar conductance proxy rather than route-finding travel time."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "procedural-cities",
        "stage": "field",
        "function": "evolve",
        "evidence": "(.2+road*.8)"
      }
    ],
    "sharedBy": [
      "procedural-cities"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 5,
    "recipeContext": 2
  },
  {
    "id": "infrastructure-settlement-feedback",
    "name": "Infrastructure-led settlement growth",
    "category": "Procedural art",
    "primaryDemo": "procedural-cities",
    "governingRules": [
      "Settlement density increases where road adjacency, accessibility, demand and buildable terrain jointly permit growth."
    ],
    "stateVariables": [
      "settlement density",
      "road adjacency",
      "accessibility",
      "terrain"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Settlement demand",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.8,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Hub count",
        "min": 1,
        "max": 4,
        "step": 1,
        "value": 2,
        "index": 3,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "New settlement appears near useful infrastructure."
    ],
    "limits": [
      "Synthetic demand and terrain; no real-world urban forecast."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/patterns.js",
        "modeId": "procedural-cities",
        "stage": "field",
        "function": "evolve",
        "evidence": "connection*max(accessibility,.05)*viable"
      }
    ],
    "sharedBy": [
      "procedural-cities"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 3
  },
  {
    "id": "metabolic-energy-selection",
    "name": "Metabolic energy selection",
    "category": "Evolutionary toys",
    "primaryDemo": "artificial-life",
    "governingRules": [
      "Energy gain from food competes with a trait-dependent cost; starvation removes poorly supported lineages."
    ],
    "stateVariables": [
      "energy",
      "resource uptake",
      "foraging trait",
      "alive state"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Metabolism",
        "min": 0.05,
        "max": 1.5,
        "step": 0.025,
        "value": 0.32,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Resource renewal",
        "min": 0.05,
        "max": 3,
        "step": 0.05,
        "value": 1,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Resource conditions favor different inherited movement/feeding traits."
    ],
    "limits": [
      "Fictional evolutionary selection within a fixed capacity."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "artificial-life",
        "stage": "particle",
        "function": "update",
        "evidence": "p.controls.y*(.5+me.aux.y*1.7)"
      }
    ],
    "sharedBy": [
      "artificial-life",
      "predator-prey",
      "ecosystem-food-web"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "vacancy-clonal-birth",
    "name": "Thresholded clonal birth",
    "category": "Evolutionary toys",
    "primaryDemo": "artificial-life",
    "governingRules": [
      "Vacant slots sample living parents above an energy threshold and copy their location, lineage and bounded starting energy."
    ],
    "stateVariables": [
      "vacancy state",
      "parent energy",
      "lineage",
      "newborn energy"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Birth threshold",
        "min": 0.7,
        "max": 2.5,
        "step": 0.05,
        "value": 1.3,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Resource renewal",
        "min": 0.05,
        "max": 3,
        "step": 0.05,
        "value": 1,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Successful populations refill empty capacity through clonal reproduction."
    ],
    "limits": [
      "Birth copies into a fixed slot pool; population cannot exceed selected capacity."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "artificial-life",
        "stage": "particle",
        "function": "update",
        "evidence": "parent.vel.w>p.controls.w"
      }
    ],
    "sharedBy": [
      "artificial-life",
      "predator-prey",
      "ecosystem-food-web"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 0
  },
  {
    "id": "bounded-mutation",
    "name": "Bounded inherited mutation",
    "category": "Evolutionary toys",
    "primaryDemo": "artificial-life",
    "governingRules": [
      "Offspring perturb the parent trait within explicit bounds, allowing variation on which energy selection can act."
    ],
    "stateVariables": [
      "parent trait",
      "mutation amplitude",
      "offspring trait"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Mutation amplitude",
        "min": 0,
        "max": 0.35,
        "step": 0.005,
        "value": 0.06,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Metabolism",
        "min": 0.05,
        "max": 1.5,
        "step": 0.025,
        "value": 0.32,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Related lineages diversify while traits remain finite."
    ],
    "limits": [
      "A fictional fixed-capacity evolutionary model. Births copy a living parent into a vacant GPU slot; the capacity is the selected count, not a promise of unlimited growth."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "artificial-life",
        "stage": "particle",
        "function": "update",
        "evidence": "clamp(parent.aux.y+mutation,.1,1.5)"
      }
    ],
    "sharedBy": [
      "artificial-life"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 1
  },
  {
    "id": "age-senescence",
    "name": "Chronological senescence",
    "category": "Evolutionary toys",
    "primaryDemo": "artificial-life",
    "governingRules": [
      "A lifespan threshold removes organisms even when food energy remains available."
    ],
    "stateVariables": [
      "age",
      "lifespan",
      "energy",
      "alive state"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Lifespan (seconds)",
        "min": 8,
        "max": 90,
        "step": 1,
        "value": 38,
        "index": 4,
        "role": "Primary experiment axis"
      },
      {
        "label": "Metabolism",
        "min": 0.05,
        "max": 1.5,
        "step": 0.025,
        "value": 0.32,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Older cohorts leave vacancies for later generations."
    ],
    "limits": [
      "A hard lifespan cutoff is an educational simplification."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "artificial-life",
        "stage": "particle",
        "function": "update",
        "evidence": "age>p.extra.x"
      }
    ],
    "sharedBy": [
      "artificial-life"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 4,
    "recipeContext": 1
  },
  {
    "id": "leaky-spiking-refractory-state",
    "name": "Leaky integrate-and-fire state",
    "category": "Excitable networks",
    "primaryDemo": "neural-particle-brain",
    "governingRules": [
      "Membrane input leaks over time; crossing a threshold emits a pulse, resets potential and starts a refractory interval."
    ],
    "stateVariables": [
      "membrane potential",
      "spike amplitude",
      "refractory clock"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Firing threshold",
        "min": 0.2,
        "max": 2,
        "step": 0.025,
        "value": 0.8,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Excitatory coupling",
        "min": 0,
        "max": 8,
        "step": 0.05,
        "value": 3.4,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Local pulses propagate in recurring spiking waves."
    ],
    "limits": [
      "Toy neural network, not a human brain scan."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "neural-particle-brain",
        "stage": "particle",
        "function": "update",
        "evidence": "membrane>p.controls.z&&refractory<=0."
      }
    ],
    "sharedBy": [
      "neural-particle-brain"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 0
  },
  {
    "id": "signed-synaptic-coupling",
    "name": "Signed synaptic transmission",
    "category": "Excitable networks",
    "primaryDemo": "neural-particle-brain",
    "governingRules": [
      "Excitatory and inhibitory local contacts contribute opposite-signed input to a receiving node."
    ],
    "stateVariables": [
      "neighbor spikes",
      "excitatory gain",
      "inhibitory gain",
      "membrane"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Excitatory coupling",
        "min": 0,
        "max": 8,
        "step": 0.05,
        "value": 3.4,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Inhibitory gain",
        "min": 0,
        "max": 6,
        "step": 0.05,
        "value": 1.6,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Competition between excitation and inhibition changes wave propagation."
    ],
    "limits": [
      "Local spatial contacts approximate synaptic links."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "neural-particle-brain",
        "stage": "particle",
        "function": "update",
        "evidence": "excitation*p.controls.x-inhibition*p.controls.y"
      }
    ],
    "sharedBy": [
      "neural-particle-brain"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "activity-dependent-plasticity",
    "name": "Activity-dependent plasticity",
    "category": "Excitable networks",
    "primaryDemo": "neural-particle-brain",
    "governingRules": [
      "Coincident activity increases a bounded synaptic-gain state while unused gain relaxes downward."
    ],
    "stateVariables": [
      "spike state",
      "neighbor excitation",
      "synaptic gain"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Plasticity rate",
        "min": 0,
        "max": 2,
        "step": 0.025,
        "value": 0.3,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Excitatory coupling",
        "min": 0,
        "max": 8,
        "step": 0.05,
        "value": 3.4,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Repeatedly active pathways gain influence relative to quiet ones."
    ],
    "limits": [
      "A scalar plasticity proxy per node, not per-synapse learning."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "neural-particle-brain",
        "stage": "particle",
        "function": "update",
        "evidence": "plasticTarget-.035*me.aux.y"
      }
    ],
    "sharedBy": [
      "neural-particle-brain"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 0
  },
  {
    "id": "localized-pacemaker",
    "name": "Localized pacemaker drive",
    "category": "Excitable networks",
    "primaryDemo": "neural-particle-brain",
    "governingRules": [
      "A spatially localized periodic input seeds repeated activation cycles in a surrounding excitable network."
    ],
    "stateVariables": [
      "position",
      "time",
      "membrane potential"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Excitatory coupling",
        "min": 0,
        "max": 8,
        "step": 0.05,
        "value": 3.4,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Firing threshold",
        "min": 0.2,
        "max": 2,
        "step": 0.025,
        "value": 0.8,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Activity recurs from a stable source region."
    ],
    "limits": [
      "Pacemaker frequency is fixed; network controls affect response."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "neural-particle-brain",
        "stage": "particle",
        "function": "update",
        "evidence": "pacemaker*p.dt*(2.+2.*sin(p.time*4.))"
      }
    ],
    "sharedBy": [
      "neural-particle-brain"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 2
  },
  {
    "id": "nearest-target-pursuit",
    "name": "Nearest-target pursuit",
    "category": "Ecological toys",
    "primaryDemo": "predator-prey",
    "governingRules": [
      "Hunters orient acceleration toward the nearest locally sensed suitable prey."
    ],
    "stateVariables": [
      "role",
      "nearest prey displacement",
      "velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Hunting speed",
        "min": 0.08,
        "max": 0.7,
        "step": 0.01,
        "value": 0.28,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Predator capacity",
        "min": 0.03,
        "max": 0.45,
        "step": 0.01,
        "value": 0.16,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Hunters collect into coherent pursuit fronts."
    ],
    "limits": [
      "Finite local sensing does not provide omniscient prey tracking."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "predator-prey",
        "stage": "particle",
        "function": "update",
        "evidence": "a+=safe(pursue)*.8"
      }
    ],
    "sharedBy": [
      "predator-prey",
      "ecosystem-food-web",
      "immune-system-agents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 0
  },
  {
    "id": "predator-triggered-flight",
    "name": "Predator-triggered flight",
    "category": "Ecological toys",
    "primaryDemo": "predator-prey",
    "governingRules": [
      "Prey add distance-weighted escape acceleration away from locally sensed hunters."
    ],
    "stateVariables": [
      "role",
      "predator displacement",
      "escape velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Predator capacity",
        "min": 0.03,
        "max": 0.45,
        "step": 0.01,
        "value": 0.16,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Hunting speed",
        "min": 0.08,
        "max": 0.7,
        "step": 0.01,
        "value": 0.28,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Prey groups split and create moving refuges ahead of hunters."
    ],
    "limits": [
      "Flight shares geometric math with separation but is gated by an antagonistic role."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "predator-prey",
        "stage": "particle",
        "function": "update",
        "evidence": "flee-=d/(rr+.0003)"
      }
    ],
    "sharedBy": [
      "predator-prey",
      "ecosystem-food-web"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 2
  },
  {
    "id": "contact-predation-energy",
    "name": "Contact predation and feeding",
    "category": "Ecological toys",
    "primaryDemo": "predator-prey",
    "governingRules": [
      "Contact removes prey energy and rewards nearby hunters, coupling population survival to local encounters."
    ],
    "stateVariables": [
      "contact state",
      "prey energy",
      "hunter energy",
      "alive state"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Hunter metabolism",
        "min": 0.02,
        "max": 0.8,
        "step": 0.01,
        "value": 0.19,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Reproduction",
        "min": 0,
        "max": 3,
        "step": 0.05,
        "value": 0.9,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Predation supports hunters while reducing accessible prey populations."
    ],
    "limits": [
      "Encounter energy is not an exact stoichiometric mass transfer."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "predator-prey",
        "stage": "particle",
        "function": "update",
        "evidence": "select(0.,3.,captured)"
      }
    ],
    "sharedBy": [
      "predator-prey",
      "ecosystem-food-web"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 4
  },
  {
    "id": "distributed-shape-assignment",
    "name": "Distributed shape-task assignment",
    "category": "Collective construction",
    "primaryDemo": "nanomachine-construction",
    "governingRules": [
      "A stable agent identifier maps to a target surface task without a central per-frame allocator."
    ],
    "stateVariables": [
      "agent index",
      "target shape",
      "assigned task point"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Target shape (0–3)",
        "min": 0,
        "max": 3,
        "step": 1,
        "value": 0,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Assembly force",
        "min": 0.1,
        "max": 8,
        "step": 0.1,
        "value": 3,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "The swarm covers sphere, cube, helix or bridge target surfaces."
    ],
    "limits": [
      "Shape selection changes a task field; it is not counted as a new mechanism."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "nanomachine-construction",
        "stage": "particle",
        "function": "update",
        "evidence": "fn assignedTarget(i:u32)"
      }
    ],
    "sharedBy": [
      "nanomachine-construction",
      "living-typography"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "target-spring-docking",
    "name": "Target spring docking",
    "category": "Collective construction",
    "primaryDemo": "nanomachine-construction",
    "governingRules": [
      "Damped springs pull an agent to its assigned task, while a positional tolerance marks successful docking."
    ],
    "stateVariables": [
      "target position",
      "position",
      "velocity",
      "docked state"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Assembly force",
        "min": 0.1,
        "max": 8,
        "step": 0.1,
        "value": 3,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Collision avoidance",
        "min": 0,
        "max": 3,
        "step": 0.05,
        "value": 0.6,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Displaced workers settle into a stable assembled structure."
    ],
    "limits": [
      "Spring constraints approximate construction rather than bonded molecular physics."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "nanomachine-construction",
        "stage": "particle",
        "function": "update",
        "evidence": "(taskPoint-pos)*p.controls.y*p.dt"
      }
    ],
    "sharedBy": [
      "nanomachine-construction",
      "living-typography"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 2
  },
  {
    "id": "damage-cooldown-repair",
    "name": "Damage cooldown and repair",
    "category": "Collective construction",
    "primaryDemo": "nanomachine-construction",
    "governingRules": [
      "Damage displaces workers and temporarily suspends their assembly force; the saved task then drives repair after a cooldown."
    ],
    "stateVariables": [
      "repair clock",
      "damage region",
      "target task",
      "velocity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Repair delay (seconds)",
        "min": 0,
        "max": 5,
        "step": 0.1,
        "value": 0.7,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Damage radius",
        "min": 0.04,
        "max": 0.5,
        "step": 0.01,
        "value": 0.2,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "A damaged shape breaks apart locally and then repairs itself."
    ],
    "limits": [
      "External pointer damage is synthetic."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "nanomachine-construction",
        "stage": "particle",
        "function": "update",
        "evidence": "cooldown=p.controls.w"
      }
    ],
    "sharedBy": [
      "nanomachine-construction"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 4
  },
  {
    "id": "bounded-confidence-exchange",
    "name": "Bounded-confidence opinion exchange",
    "category": "Opinion toys",
    "primaryDemo": "social-consensus",
    "governingRules": [
      "Only opinions within a confidence bound contribute to an agent’s averaging update."
    ],
    "stateVariables": [
      "opinion",
      "confidence threshold",
      "contact opinions"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Confidence bound",
        "min": 0.02,
        "max": 2,
        "step": 0.02,
        "value": 0.45,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Influence rate",
        "min": 0,
        "max": 5,
        "step": 0.05,
        "value": 1,
        "index": 1,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Narrow bounds preserve several clusters while broad bounds permit convergence."
    ],
    "limits": [
      "Synthetic opinion toy, not real-world forecasting."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "social-consensus",
        "stage": "particle",
        "function": "update",
        "evidence": "if(abs(delta)<p.controls.x)"
      }
    ],
    "sharedBy": [
      "social-consensus"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 1
  },
  {
    "id": "stubborn-opinion-pinning",
    "name": "Stubborn opinion pinning",
    "category": "Opinion toys",
    "primaryDemo": "social-consensus",
    "governingRules": [
      "A fixed subset retains its initial opinion instead of applying the averaging update."
    ],
    "stateVariables": [
      "opinion",
      "initial opinion",
      "stubbornness seed"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Stubborn fraction",
        "min": 0,
        "max": 0.8,
        "step": 0.01,
        "value": 0.08,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Confidence bound",
        "min": 0.02,
        "max": 2,
        "step": 0.02,
        "value": 0.45,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Persistent minorities can anchor otherwise changing communities."
    ],
    "limits": [
      "Stubborn membership is assigned by a seeded trait threshold."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "social-consensus",
        "stage": "particle",
        "function": "update",
        "evidence": "opinion=me.aux.z"
      }
    ],
    "sharedBy": [
      "social-consensus"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 0
  },
  {
    "id": "sparse-intercommunity-bridges",
    "name": "Sparse intercommunity bridge contacts",
    "category": "Opinion toys",
    "primaryDemo": "social-consensus",
    "governingRules": [
      "A bounded set of deterministic long-range contacts adds weighted cross-community influence to the local network."
    ],
    "stateVariables": [
      "community",
      "bridge contacts",
      "opinion difference"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Bridge contacts",
        "min": 0,
        "max": 2,
        "step": 0.025,
        "value": 0.25,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Confidence bound",
        "min": 0.02,
        "max": 2,
        "step": 0.02,
        "value": 0.45,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Additional bridges create exchange between otherwise separated communities."
    ],
    "limits": [
      "Sampled synthetic topology; not a real social network."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "social-consensus",
        "stage": "particle",
        "function": "update",
        "evidence": "change+=delta*p.controls.w"
      }
    ],
    "sharedBy": [
      "social-consensus"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 0
  },
  {
    "id": "desired-velocity-relaxation",
    "name": "Desired-velocity goal seeking",
    "category": "Collective navigation",
    "primaryDemo": "crowd-evacuation",
    "governingRules": [
      "Velocity relaxes toward a speed-limited direction to an assigned exit while local avoidance modifies the route."
    ],
    "stateVariables": [
      "goal",
      "desired velocity",
      "velocity",
      "position"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Goal response",
        "min": 0.2,
        "max": 8,
        "step": 0.1,
        "value": 3,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Desired speed",
        "min": 0.06,
        "max": 0.7,
        "step": 0.01,
        "value": 0.28,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Agents form directed lanes toward available exits."
    ],
    "limits": [
      "A social-force toy, not an evacuation safety assessment."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "crowd-evacuation",
        "stage": "particle",
        "function": "update",
        "evidence": "(desired-me.vel.xyz)*p.controls.w"
      }
    ],
    "sharedBy": [
      "crowd-evacuation",
      "swarm-robotics"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 0
  },
  {
    "id": "absorbing-exit-clock",
    "name": "Absorbing exits and passage time",
    "category": "Collective navigation",
    "primaryDemo": "crowd-evacuation",
    "governingRules": [
      "Crossing an exit region removes an agent from the active crowd and stores its first-passage simulation time."
    ],
    "stateVariables": [
      "exit region",
      "alive state",
      "exit time"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Door half-width",
        "min": 0.035,
        "max": 0.28,
        "step": 0.005,
        "value": 0.085,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Desired speed",
        "min": 0.06,
        "max": 0.7,
        "step": 0.01,
        "value": 0.28,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "The remaining crowd decreases and a passage-time distribution accumulates."
    ],
    "limits": [
      "Geometry and contact assumptions limit any real-world interpretation."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "crowd-evacuation",
        "stage": "particle",
        "function": "update",
        "evidence": "if(pos.x>.955&&abs(pos.y-lane)<p.controls.z)"
      }
    ],
    "sharedBy": [
      "crowd-evacuation"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 0
  },
  {
    "id": "resource-uptake",
    "name": "Resource-to-energy uptake",
    "category": "Ecological toys",
    "primaryDemo": "ecosystem-food-web",
    "governingRules": [
      "A primary producer converts local nutrient concentration into energy; its presence reduces the same resource field."
    ],
    "stateVariables": [
      "nutrient concentration",
      "producer energy",
      "uptake deposits"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Primary productivity",
        "min": 0.1,
        "max": 2.5,
        "step": 0.05,
        "value": 1,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Mortality cost",
        "min": 0.01,
        "max": 0.8,
        "step": 0.01,
        "value": 0.18,
        "index": 3,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Primary productivity supplies the rest of the synthetic food web."
    ],
    "limits": [
      "Dimensionless synthetic energy; no biological calibration."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "ecosystem-food-web",
        "stage": "particle",
        "function": "update",
        "evidence": "gain=f.x*p.controls.x*.6"
      }
    ],
    "sharedBy": [
      "ecosystem-food-web",
      "artificial-life",
      "predator-prey"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 3
  },
  {
    "id": "detritus-nutrient-recycling",
    "name": "Detritus nutrient recycling",
    "category": "Ecological toys",
    "primaryDemo": "ecosystem-food-web",
    "governingRules": [
      "Dead agents deposit detritus; decay transfers the detritus field back into available nutrients."
    ],
    "stateVariables": [
      "detritus",
      "nutrient concentration",
      "mortality deposits"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Mortality cost",
        "min": 0.01,
        "max": 0.8,
        "step": 0.01,
        "value": 0.18,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Primary productivity",
        "min": 0.1,
        "max": 2.5,
        "step": 0.05,
        "value": 1,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Matter from dead populations returns to the resource pool."
    ],
    "limits": [
      "Local field recycling is approximate and externally replenished."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "ecosystem-food-web",
        "stage": "field",
        "function": "evolve",
        "evidence": "let rot=min(f.y,p.dt*.12)"
      }
    ],
    "sharedBy": [
      "ecosystem-food-web"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 0
  },
  {
    "id": "least-covered-sector-allocation",
    "name": "Least-covered-sector allocation",
    "category": "Collective navigation",
    "primaryDemo": "swarm-robotics",
    "governingRules": [
      "Each robot probes nearby directions and chooses the lowest-coverage accessible sector."
    ],
    "stateVariables": [
      "coverage probes",
      "goal direction",
      "obstacle penalty"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Robot speed",
        "min": 0.03,
        "max": 0.45,
        "step": 0.01,
        "value": 0.17,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Inspection radius",
        "min": 0.01,
        "max": 0.15,
        "step": 0.005,
        "value": 0.04,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Robots distribute inspection effort toward less visited space."
    ],
    "limits": [
      "Greedy local sensing does not guarantee globally optimal coverage."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "swarm-robotics",
        "stage": "particle",
        "function": "update",
        "evidence": "if(score<best)"
      }
    ],
    "sharedBy": [
      "swarm-robotics"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 2
  },
  {
    "id": "inspection-memory-feedback",
    "name": "Inspection memory feedback",
    "category": "Collective navigation",
    "primaryDemo": "swarm-robotics",
    "governingRules": [
      "Visited ground gains bounded inspection memory and then decays, creating negative feedback against repeated immediate visits."
    ],
    "stateVariables": [
      "coverage field",
      "visit deposits",
      "revisit decay"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Revisit decay",
        "min": 0,
        "max": 0.2,
        "step": 0.005,
        "value": 0.025,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Inspection radius",
        "min": 0.01,
        "max": 0.15,
        "step": 0.005,
        "value": 0.04,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "The swarm must leave well-covered regions and later return as memory fades."
    ],
    "limits": [
      "Inspection is a proxy field rather than actual sensing data."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "swarm-robotics",
        "stage": "field",
        "function": "evolve",
        "evidence": "depositAt(k).x*p.dt*2.-p.dt*p.controls.w"
      }
    ],
    "sharedBy": [
      "swarm-robotics"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 2
  },
  {
    "id": "contact-infection",
    "name": "Contact-driven host infection",
    "category": "Fictional biological toys",
    "primaryDemo": "immune-system-agents",
    "governingRules": [
      "Local pathogen contact increases a host infection state while clearance and recovery reduce it."
    ],
    "stateVariables": [
      "host infection",
      "pathogen exposure",
      "defender activity"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Contact transmission",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 0.8,
        "index": 0,
        "role": "Primary experiment axis"
      },
      {
        "label": "Clearance strength",
        "min": 0.05,
        "max": 5,
        "step": 0.05,
        "value": 1.4,
        "index": 3,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Synthetic infection spreads through contact neighborhoods."
    ],
    "limits": [
      "Entirely fictional; no clinical claims or disease calibration."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "immune-system-agents",
        "stage": "particle",
        "function": "update",
        "evidence": "exposure*p.controls.x*.12"
      }
    ],
    "sharedBy": [
      "immune-system-agents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 0,
    "recipeContext": 3
  },
  {
    "id": "host-coupled-pathogen-release",
    "name": "Host-coupled pathogen release",
    "category": "Fictional biological toys",
    "primaryDemo": "immune-system-agents",
    "governingRules": [
      "Infected hosts can seed a new pathogen into an inactive pathogen slot, coupling reproduction to host state."
    ],
    "stateVariables": [
      "host infection",
      "pathogen vacancy",
      "replication probability"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Pathogen replication",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 0.9,
        "index": 1,
        "role": "Primary experiment axis"
      },
      {
        "label": "Contact transmission",
        "min": 0,
        "max": 4,
        "step": 0.05,
        "value": 0.8,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Active pathogen count depends on the infected-host population."
    ],
    "limits": [
      "A fictional role transition rather than a biological pathogen model."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "immune-system-agents",
        "stage": "particle",
        "function": "update",
        "evidence": "q.aux.x>.35&&rand(i+t*23u)<p.dt*p.controls.y*.2"
      }
    ],
    "sharedBy": [
      "immune-system-agents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 1,
    "recipeContext": 0
  },
  {
    "id": "exposure-recognition-activation",
    "name": "Exposure-dependent recognition",
    "category": "Fictional biological toys",
    "primaryDemo": "immune-system-agents",
    "governingRules": [
      "Patrol exposure increases activation, amplified by a memory-like state; spontaneous deactivation opposes it."
    ],
    "stateVariables": [
      "patrol activation",
      "exposure",
      "recognition gain",
      "memory"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Recognition",
        "min": 0.05,
        "max": 4,
        "step": 0.05,
        "value": 1,
        "index": 2,
        "role": "Primary experiment axis"
      },
      {
        "label": "Memory acquisition",
        "min": 0,
        "max": 2,
        "step": 0.025,
        "value": 0.4,
        "index": 4,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Patrols become activated near invaders and infection signals."
    ],
    "limits": [
      "A synthetic recognition rule, not an immune assay."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "immune-system-agents",
        "stage": "particle",
        "function": "update",
        "evidence": "exposure*p.controls.z*(1.+memory)"
      }
    ],
    "sharedBy": [
      "immune-system-agents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 2,
    "recipeContext": 4
  },
  {
    "id": "activation-mediated-clearance",
    "name": "Activation-mediated clearance",
    "category": "Fictional biological toys",
    "primaryDemo": "immune-system-agents",
    "governingRules": [
      "Activated nearby patrols reduce pathogen energy and can clear infection in contacted hosts."
    ],
    "stateVariables": [
      "defender activation",
      "pathogen energy",
      "host infection"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Clearance strength",
        "min": 0.05,
        "max": 5,
        "step": 0.05,
        "value": 1.4,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Recognition",
        "min": 0.05,
        "max": 4,
        "step": 0.05,
        "value": 1,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Local activated defenses suppress nearby invaders."
    ],
    "limits": [
      "Fictional clearance strength has no treatment interpretation."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "immune-system-agents",
        "stage": "particle",
        "function": "update",
        "evidence": "defenders*p.controls.w*.65"
      }
    ],
    "sharedBy": [
      "immune-system-agents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 2
  },
  {
    "id": "acquired-sensitization-memory",
    "name": "Acquired recognition sensitization",
    "category": "Fictional biological toys",
    "primaryDemo": "immune-system-agents",
    "governingRules": [
      "Activation increases a bounded memory-like trait which subsequently amplifies recognition and slowly decays."
    ],
    "stateVariables": [
      "activation",
      "memory-like trait",
      "recognition gain"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Memory acquisition",
        "min": 0,
        "max": 2,
        "step": 0.025,
        "value": 0.4,
        "index": 4,
        "role": "Primary experiment axis"
      },
      {
        "label": "Recognition",
        "min": 0.05,
        "max": 4,
        "step": 0.05,
        "value": 1,
        "index": 2,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Previously active patrols become faster responders to later exposure."
    ],
    "limits": [
      "Educational state memory; not a model of human immunological memory."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/modes/agents.js",
        "modeId": "immune-system-agents",
        "stage": "particle",
        "function": "update",
        "evidence": "state*p.extra.x*.12-memory*.008"
      }
    ],
    "sharedBy": [
      "immune-system-agents"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 4,
    "recipeContext": 2
  },
  {
    "id": "reflecting-wall-contact",
    "name": "Reflecting dissipative wall contact",
    "category": "Fluid mechanics",
    "primaryDemo": "sph-fluid",
    "governingRules": [
      "Leaving a containing wall clamps position and reverses the outgoing velocity with a restitution factor."
    ],
    "stateVariables": [
      "position",
      "velocity",
      "wall normal",
      "restitution"
    ],
    "passes": [
      "GPU spatial/deposit binning",
      "GPU field evolution",
      "GPU particle update",
      "GPU rendering"
    ],
    "controls": [
      {
        "label": "Gravity",
        "min": 0,
        "max": 2,
        "step": 0.05,
        "value": 0.7,
        "index": 3,
        "role": "Primary experiment axis"
      },
      {
        "label": "Rest density",
        "min": 0.5,
        "max": 10,
        "step": 0.1,
        "value": 6,
        "index": 0,
        "role": "Coupled context axis"
      }
    ],
    "outcomes": [
      "Fluid and particle samples remain contained and lose energy at impacts."
    ],
    "limits": [
      "Restitution is fixed at 0.65; controls change contact frequency indirectly."
    ],
    "sources": [
      {
        "file": "public/particle-compute-atlas/shaders.js",
        "modeId": "sph-fluid",
        "stage": "COMMON",
        "function": "bounce",
        "evidence": "b.vel[j]=-b.vel[j]*.65"
      }
    ],
    "sharedBy": [
      "sph-fluid",
      "molecular-dynamics",
      "n-body-gravity",
      "ferrofluid"
    ],
    "status": {
      "implemented": true,
      "sourceTested": true,
      "gpuModeVerified": true,
      "mechanismOutcomeVerified": false,
      "presetOutcomeVerified": false,
      "previewVerified": false
    },
    "recipeFocus": 3,
    "recipeContext": 0
  }
];
export const mechanismById=Object.fromEntries(mechanisms.map(m=>[m.id,m]));
export const mechanismsForDemo=id=>mechanisms.filter(m=>m.sharedBy.includes(id));
