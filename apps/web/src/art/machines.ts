import airFilter from './air-filter.png';
import capacitorPress from './capacitor-press.png';
import generator from './generator.png';
import gridConnection from './grid-connection.png';
import coilWinder from './coil-winder.png';
import pcbEtcher from './pcb-etcher.png';
import smtLine from './smt-line.png';
import assembler from './assembler.png';
import coffee from './coffee.png';
import conveyorFast from './conveyor-fast.png';
import conveyor from './conveyor.png';
import conveyorExpress from './conveyor-express.png';
import desk from './desk.png';
import door from './door.png';
import headquarters from './headquarters.png';
import lab from './lab.png';
import merger from './merger.png';
import packager from './packager.png';
import receiving from './receiving.png';
import shipping from './shipping.png';
import sofa from './sofa.png';
import splitter from './splitter.png';
import smartSplitter from './smart-splitter.png';
import storage from './storage.png';
import tester from './tester.png';
import wall from './wall.png';
import warehouse from './warehouse.png';
import workstation from './workstation.png';
import plant from './plant.png';
import ramFab from './ram-fab.png';
import cpuFab from './cpu-fab.png';
import gpuFab from './gpu-fab.png';
import tunnelEntrance from './tunnel-entrance.png';
import tunnelExit from './tunnel-exit.png';
import rampUp from './ramp-up.png';
import rampDown from './ramp-down.png';
import solarPanel from './solar-panel.png';
import battery from './battery.png';
import ups from './ups.png';
import extractor from './extractor.png';
import copperMill from './copper-mill.png';
import kiln from './kiln.png';
import ferriteFurnace from './ferrite-furnace.png';
import waterPumpArt from './water-pump.png';
import oilPumpArt from './oil-pump.png';
import pressurizerArt from './pressurizer.png';
import wellExtractorArt from './well-extractor.png';
import fluidTankArt from './fluid-tank.png';
import biomassBurnerArt from './biomass-burner.png';
import coalGeneratorArt from './coal-generator.png';
import fuelGeneratorArt from './fuel-generator.png';
import geothermalArt from './geothermal.png';
import nuclearPlantArt from './nuclear-plant.png';
import fusionReactorArt from './fusion-reactor.png';
import smelterArt from './smelter.png';
import alloyFurnaceArt from './alloy-furnace.png';
import pressArt from './press.png';
import assemblyStationArt from './assembly-station.png';
import fabLineArt from './fab-line.png';
import chemPlantArt from './chem-plant.png';
import mixerArt from './mixer.png';
import cannerArt from './canner.png';
import ionImplanterArt from './ion-implanter.png';
import quantumFabArt from './quantum-fab.png';
import recyclerArt from './recycler.png';
import type { ConveyorType, MachineType } from '@silicon-empire/game-data';

export const MACHINE_ART: Record<MachineType, string> = {
  storage, assembler, tester, receiving, conveyor, splitter, merger, packager, warehouse,
  'conveyor-fast': conveyorFast, headquarters, lab, 'conveyor-express': conveyorExpress, shipping,
  wall, door, sofa, coffee, desk, 'air-filter': airFilter,
  'capacitor-press': capacitorPress, 'pcb-etcher': pcbEtcher, 'coil-winder': coilWinder, 'smt-line': smtLine,
  'grid-connection': gridConnection, generator, workstation, plant,
  'ram-fab': ramFab, 'cpu-fab': cpuFab, 'gpu-fab': gpuFab, 'tunnel-entrance': tunnelEntrance, 'tunnel-exit': tunnelExit,
  'ramp-up': rampUp, 'ramp-down': rampDown, 'solar-panel': solarPanel, battery, ups,
  extractor, 'copper-mill': copperMill, kiln, 'ferrite-furnace': ferriteFurnace, 'smart-splitter': smartSplitter,
  'water-pump': waterPumpArt,
  'oil-pump': oilPumpArt,
  'pressurizer': pressurizerArt,
  'well-extractor': wellExtractorArt,
  'fluid-tank': fluidTankArt,
  'biomass-burner': biomassBurnerArt,
  'coal-generator': coalGeneratorArt,
  'fuel-generator': fuelGeneratorArt,
  'geothermal': geothermalArt,
  'nuclear-plant': nuclearPlantArt,
  'fusion-reactor': fusionReactorArt,
  'smelter': smelterArt,
  'alloy-furnace': alloyFurnaceArt,
  'press': pressArt,
  'assembly-station': assemblyStationArt,
  'fab-line': fabLineArt,
  'chem-plant': chemPlantArt,
  'mixer': mixerArt,
  'canner': cannerArt,
  'ion-implanter': ionImplanterArt,
  'quantum-fab': quantumFabArt,
  'recycler': recyclerArt,
};
export { default as CABLE_ART } from './cable.png';
export { default as PIPE_ART } from './pipe.png';
import conveyorBelt from './conveyor-belt.png';
import conveyorTurnBelt from './conveyor-turn-belt.png';
import conveyorFastBelt from './conveyor-fast-belt.png';
import conveyorFastTurnBelt from './conveyor-fast-turn-belt.png';
import conveyorExpressBelt from './conveyor-express-belt.png';
import conveyorExpressTurnBelt from './conveyor-express-turn-belt.png';

/** Animated belts: BELT_FRAMES frames of one tile side by side, the print scrolling BELT_PERIOD px over a cycle. */
export const BELT_FRAMES = 8;
export const BELT_PERIOD = 16;
export const BELT_ART: Record<ConveyorType, { readonly straight: string; readonly turn: string }> = {
  conveyor: { straight: conveyorBelt, turn: conveyorTurnBelt },
  'conveyor-fast': { straight: conveyorFastBelt, turn: conveyorFastTurnBelt },
  'conveyor-express': { straight: conveyorExpressBelt, turn: conveyorExpressTurnBelt },
};
