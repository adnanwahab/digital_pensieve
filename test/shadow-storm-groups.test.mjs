import { describe, expect, test } from 'bun:test';
import { Game } from '../public/shadow-storm/core.js';

function army() {
  const game = new Game().start();
  game.cast('clones');
  return game;
}
const selected = game => game.selectedClones.map(clone => clone.id).sort((a, b) => a - b);
const expectOnlyOrder = (game, ids, order, otherOrder = 'follow') => {
  const members = new Set(ids);
  expect(game.clones.every(clone => clone.mode === (members.has(clone.id) ? order : otherOrder))).toBe(true);
};

describe('arbitrary shadow clone selection', () => {
  test('a selection spanning squads receives an order without changing the rest of the army', () => {
    const game = army();
    expect(game.selectedCloneIds.size).toBe(1000);
    expect(game.selectClones([0, 334, 999, 334, -1, 1000, NaN, '1'])).toBe(3);
    expect(selected(game)).toEqual([0, 334, 999]);
    expect(game.group).toBe('selected');
    expect(game.selectionScope).toBe('custom');
    expect(game.setOrder('flank')).toBe(true);
    expectOnlyOrder(game, [0, 334, 999], 'flank');
    expect(game.groupOrders).toEqual({ alpha: 'follow', bravo: 'follow', charlie: 'follow' });
    expect(game.stats.orders).toBe(1);
  });

  test('additive selection and toggling change membership once per ID', () => {
    const game = army();
    game.selectClones([2, 3]);
    expect(game.selectClones(new Set([3, 4]), { additive: true })).toBe(3);
    expect(selected(game)).toEqual([2, 3, 4]);
    expect(game.selectClones([3, 3, 5], { toggle: true })).toBe(3);
    expect(selected(game)).toEqual([2, 4, 5]);
    game.clones[4].alive = false;
    game.selectClones([6], { additive: true });
    expect(selected(game)).toEqual([2, 5, 6]);
    expect(game.selectedCloneIds.has(4)).toBe(false);
  });

  test('deselecting prevents an empty mouse selection from commanding all shadows', () => {
    const game = army();
    game.selectClones([2, 7]);
    game.selectClones([]);
    expect(game.group).toBe('selected');
    expect(game.setOrder('attack')).toBe(false);
    expect(game.stats.orders).toBe(0);
    expect(game.clones.every(clone => clone.mode === 'follow')).toBe(true);
    game.selectClones([5]);
    expect(game.clearSelection()).toBe(true);
    expect(game.selectedClones).toHaveLength(0);
    expect(game.setGroup('selected')).toBe(false);
    expect(game.setOrder('henge', 'selected')).toBe(false);
    expect(game.clones.some(clone => clone.henge)).toBe(false);
  });

  test('henge and substitution operate on the selected clones, including mixed squads', () => {
    const game = army();
    const ids = [2, 501, 888];
    const positions = game.clones.map(clone => [clone.x, clone.z]);
    const playerBefore = { x: game.player.x, z: game.player.z, chakra: game.player.chakra };
    game.selectClones(ids);
    expect(game.setOrder('henge')).toBe(true);
    expect(game.clones.every(clone => clone.henge === ids.includes(clone.id))).toBe(true);
    expect(game.player.henge).toBe(false);
    expect(game.setOrder('substitution')).toBe(true);
    expectOnlyOrder(game, ids, 'substitution');
    expect(game.selectedClones.every(clone => !clone.henge && clone.substituteUntil > game.time)).toBe(true);
    expect(game.selectedClones.some(clone => Math.hypot(clone.x - positions[clone.id][0], clone.z - positions[clone.id][1]) > 1)).toBe(true);
    expect(game.clones.filter(clone => !ids.includes(clone.id)).every(clone => clone.x === positions[clone.id][0] && clone.z === positions[clone.id][1])).toBe(true);
    expect({ x: game.player.x, z: game.player.z, chakra: game.player.chakra }).toEqual(playerBefore);
  });

  test('selection describes mixed orders and a squad preset replaces a custom subset', () => {
    const game = army();
    game.selectClones([0]); game.setOrder('attack');
    game.selectClones([0, 1]);
    expect(game.order).toBe('mixed');
    expect(game.setGroup('bravo')).toBe(true);
    expect(game.selectionScope).toBe('squad');
    expect(game.selectedClones).toHaveLength(333);
    expect(game.selectedClones.every(clone => clone.group === 'bravo')).toBe(true);
    expect(game.setGroup('all')).toBe(true);
    expect(game.selectedClones).toHaveLength(1000);
    expect(game.selectionScope).toBe('all');
  });
});

describe('saved clone control groups', () => {
  test('saved groups retain their own membership across replace, append, and overlapping groups', () => {
    const game = army();
    game.selectClones([1, 2]);
    expect(game.assignControlGroup(1)).toBe(true);
    game.selectClones([2, 3]); game.assignControlGroup('2');
    game.selectClones([3, 4]); game.assignControlGroup('group1', { append: true });
    expect(game.controlGroups['1']).toEqual([1, 2, 3, 4]);
    expect(game.controlGroups['2']).toEqual([2, 3]);
    game.selectClones([7]);
    expect(game.selectControlGroup('2', { additive: true })).toBe(true);
    expect(selected(game)).toEqual([2, 3, 7]);
    expect(game.activeControlGroup).toBe(null);
    expect(game.selectControlGroup('1')).toBe(true);
    expect(selected(game)).toEqual([1, 2, 3, 4]);
    expect(game.activeControlGroup).toBe('1');
    expect(game.group).toBe('selected');
    game.selectClones([9]); game.assignControlGroup('1');
    expect(game.controlGroups['1']).toEqual([9]);
    expect(game.controlGroups['2']).toEqual([2, 3]);
  });

  test('a named control-group order selects that group and leaves other clones untouched', () => {
    const game = army();
    const ids = [8, 400, 700];
    const events = []; game.onEvent = event => events.push(event);
    game.selectClones(ids); game.assignControlGroup(4);
    game.setGroup('all');
    expect(game.setOrder('defend', 'group4')).toBe(true);
    expectOnlyOrder(game, ids, 'defend');
    expect(selected(game)).toEqual(ids);
    expect(game.activeControlGroup).toBe('4');
    expect(events.findLast(event => event.type === 'order')).toMatchObject({ group: 'selected', slot: '4', count: 3, order: 'defend' });
    expect(game.groupOrders).toEqual({ alpha: 'follow', bravo: 'follow', charlie: 'follow' });
  });

  test('empty and invalid slots preserve the current selection and never assign an entire army', () => {
    const game = army();
    game.selectClones([10, 20]); game.assignControlGroup(3);
    const before = game.snapshot();
    expect(game.selectControlGroup(1)).toBe(false);
    expect(game.setOrder('attack', 'group2')).toBe(false);
    expect(game.selectControlGroup(0)).toBe(false);
    expect(game.assignControlGroup(10)).toBe(false);
    expect(game.snapshot()).toEqual(before);
    game.clearSelection();
    expect(game.assignControlGroup(1)).toBe(false);
    expect(game.controlGroups['1']).toEqual([]);
    expect(game.controlGroups['3']).toEqual([10, 20]);
  });

  test('recalling filters dead and missing IDs; restoring the army keeps valid saved memberships', () => {
    const game = army();
    game.selectClones([1, 5, 9]); game.assignControlGroup(2);
    game.clones[5].alive = false;
    game.controlGroups['2'].push(1009);
    expect(game.selectControlGroup(2)).toBe(true);
    expect(selected(game)).toEqual([1, 9]);
    expect(game.controlGroups['2']).toEqual([1, 9]);
    game.summonClones();
    expect(game.clones).toHaveLength(1000);
    expect(game.clones.every(clone => clone.alive)).toBe(true);
    expect(game.selectControlGroup(2)).toBe(true);
    expect(selected(game)).toEqual([1, 9]);
    expect(game.controlGroups['2']).toEqual([1, 9]);
  });

  test('a preset chosen before summoning selects that squad when the army arrives', () => {
    const game = new Game().start();
    expect(game.assignControlGroup(1)).toBe(false);
    expect(game.selectClones([0, 1])).toBe(0);
    expect(game.setGroup('alpha')).toBe(true);
    expect(game.cast('clones')).toBe(true);
    expect(game.group).toBe('alpha');
    expect(game.selectedClones).toHaveLength(334);
    expect(game.selectedClones.every(clone => clone.group === 'alpha')).toBe(true);
    expect(game.assignControlGroup(9)).toBe(true);
    expect(game.controlGroups['9']).toHaveLength(334);
  });

  test('paused group orders cannot change selection or combat behavior', () => {
    const game = army();
    game.selectClones([3]); game.assignControlGroup(1);
    game.selectClones([7]); game.paused = true;
    const before = game.snapshot();
    expect(game.setOrder('attack', 'group1')).toBe(false);
    expect(game.snapshot()).toEqual(before);
    expect(game.clones.every(clone => clone.mode === 'follow')).toBe(true);
  });

  test('snapshots serialize group IDs without sharing arrays and reset clears the entire group setup', () => {
    const game = army();
    game.selectClones([0, 3]); game.assignControlGroup(1);
    const snapshot = game.snapshot();
    expect(JSON.parse(JSON.stringify(snapshot)).selectedCloneIds).toEqual([0, 3]);
    snapshot.controlGroups['1'].push(99); snapshot.selectedCloneIds.push(88);
    expect(game.controlGroups['1']).toEqual([0, 3]);
    expect(selected(game)).toEqual([0, 3]);
    game.reset();
    expect(game.selectedCloneIds.size).toBe(0);
    expect(game.activeControlGroup).toBe(null);
    expect(Object.keys(game.controlGroups)).toHaveLength(9);
    expect(Object.values(game.controlGroups).every(ids => ids.length === 0)).toBe(true);
    expect(game.selectionScope).toBe('all');
    expect(game.group).toBe('all');
  });
});
