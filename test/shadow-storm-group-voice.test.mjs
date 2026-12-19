import { describe, expect, test } from 'bun:test';
import { parseCommand } from '../public/shadow-storm/voice.js';
import { LOCAL_GRAMMAR } from '../public/shadow-storm/local-voice.js';

describe('voice selection and control groups', () => {
  test('spoken selection commands select all, clear, and select named squads', () => {
    expect(parseCommand('select all clones')).toEqual({ type: 'selection', action: 'all' });
    expect(parseCommand('please select everyone')).toEqual({ type: 'selection', action: 'all' });
    expect(parseCommand('clear my selection')).toEqual({ type: 'selection', action: 'clear' });
    expect(parseCommand('deselect all')).toEqual({ type: 'selection', action: 'clear' });
    for (const group of ['alpha', 'bravo', 'charlie']) expect(parseCommand(`select ${group}`)).toEqual({ type: 'selection', action: 'squad', group });
  });

  test('selection can be assigned or appended to any of nine slots', () => {
    const words = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    for (const [index, word] of words.entries()) {
      const slot = index + 1;
      expect(parseCommand(`assign selection to group ${word}`)).toEqual({ type: 'control-group', action: 'assign', slot });
      expect(parseCommand(`make these control group ${slot}`)).toEqual({ type: 'control-group', action: 'assign', slot });
      expect(parseCommand(`add selection to group ${word}`)).toEqual({ type: 'control-group', action: 'add', slot });
    }
  });

  test('numbered groups are recalled by voice without issuing an order', () => {
    expect(parseCommand('control group three')).toEqual({ type: 'control-group', action: 'select', slot: 3 });
    expect(parseCommand('select group 1')).toEqual({ type: 'control-group', action: 'select', slot: 1 });
    expect(parseCommand('group number nine')).toEqual({ type: 'control-group', action: 'select', slot: 9 });
    expect(parseCommand('group2')).toEqual({ type: 'control-group', action: 'select', slot: 2 });
  });

  test('number homophones are interpreted only in an explicit group context', () => {
    expect(parseCommand('group too attack')).toEqual({ type: 'order', order: 'attack', group: 'group2' });
    expect(parseCommand('control group for flank')).toEqual({ type: 'order', order: 'flank', group: 'group4' });
    expect(parseCommand('group ate defend')).toEqual({ type: 'order', order: 'defend', group: 'group8' });
    expect(parseCommand('too')).toBeNull(); expect(parseCommand('for')).toBeNull();
    expect(parseCommand('group zero attack')).toBeNull(); expect(parseCommand('group ten attack')).toBeNull();
    expect(parseCommand('group 12 attack')).toBeNull(); expect(parseCommand('group one hundred attack')).toBeNull();
  });

  test('group orders address the intended slot and include defensive jutsu', () => {
    expect(parseCommand('group one attack')).toEqual({ type: 'order', order: 'attack', group: 'group1' });
    expect(parseCommand('control group two flank')).toEqual({ type: 'order', order: 'flank', group: 'group2' });
    expect(parseCommand('group three use substitution')).toEqual({ type: 'order', order: 'substitution', group: 'group3' });
    expect(parseCommand('group four transform')).toEqual({ type: 'order', order: 'henge', group: 'group4' });
    expect(parseCommand('group five follow me')).toEqual({ type: 'order', order: 'follow', group: 'group5' });
  });

  test('bare orders keep the current mouse selection while explicit army orders address everyone', () => {
    for (const order of ['attack', 'flank', 'defend', 'follow', 'scatter']) expect(parseCommand(order)).toEqual({ type: 'order', order, group: 'current' });
    expect(parseCommand('selected clones attack')).toEqual({ type: 'order', order: 'attack', group: 'selected' });
    expect(parseCommand('these clones defend me')).toEqual({ type: 'order', order: 'defend', group: 'selected' });
    expect(parseCommand('everyone attack')).toEqual({ type: 'order', order: 'attack', group: 'all' });
    expect(parseCommand('all clones use substitution')).toEqual({ type: 'order', order: 'substitution', group: 'all' });
    expect(parseCommand('alpha attack')).toEqual({ type: 'order', order: 'attack', group: 'alpha' });
  });

  test('summoning and player jutsu retain their meanings', () => {
    for (const phrase of ['a thousand shadow clones', 'one thousand shadow clones', 'shadow clone']) expect(parseCommand(phrase)).toEqual({ type: 'cast', ability: 'clones' });
    for (const [phrase, ability] of [['rasengan', 'rasengan'], ['sure can', 'shuriken'], ['substitution', 'substitution'], ['henge', 'henge'], ['fireball', 'fireball']]) expect(parseCommand(phrase)).toEqual({ type: 'cast', ability });
    expect(parseCommand('alpha')).toEqual({ type: 'group', group: 'alpha' });
  });

  test('the offline grammar contains usable selection, assignment, recall, and group orders', () => {
    for (const phrase of ['select all clones', 'clear selection', 'select alpha', 'selected clones attack', 'these clones use substitution', 'assign selection to group one', 'make these control group two', 'add selection to group three', 'select group four', 'control group five', 'group six attack', 'control group seven flank', 'group eight use substitution', 'group nine transform', '[unk]']) expect(LOCAL_GRAMMAR).toContain(phrase);
    expect(new Set(LOCAL_GRAMMAR).size).toBe(LOCAL_GRAMMAR.length);
  });
});
