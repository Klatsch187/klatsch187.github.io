/**
 * What stands on the Lake Thun model: the castle, a boat, and the three
 * disciplines going round in small circles. The figures are toys on a map;
 * they do not show the race course.
 */
import { Runner, facing, loadProps, propMaterial } from './props.js';

// Kilometres from the north-west corner of the block (E 2 604 000, N 1 186 000).
const CASTLE = [10.63, 7.25], BOAT = [20.2, 16.4];
const CASTLE_SIZE = 3.8;
// Centre, half-axes and direction of each little round.
const ROUNDS = {
  swimmer: { x: 12.5, y: 11.2, rx: 0.9, ry: 0.34, lean: 47, seconds: 34, scale: 13 },
  cyclist: { x: 5.2, y: 4.6, rx: 2.4, ry: 1.1, lean: 60, seconds: 19, scale: 12 },
  runner: { x: 8.6, y: 11.4, rx: 1.4, ry: 0.7, lean: 50, seconds: 26, scale: 15 },
};

export const dressThun = ({ url, km }) => async (api) => {
  const props = await loadProps(url, propMaterial(api.uniforms));
  const add = (name, scale) => {
    const model = props.copy(name);
    model.scale.setScalar(scale);
    api.scene.add(model);
    return model;
  };
  const castle = add('castle', CASTLE_SIZE), boat = add('boat', 11);
  castle.rotation.y = (-150 * Math.PI) / 180;
  const swimmer = add('swimmer', ROUNDS.swimmer.scale), cyclist = add('cyclist', ROUNDS.cyclist.scale);
  const runner = new Runner(add('runner', ROUNDS.runner.scale));

  const spot = (round, t) => {
    const a = t * 2 * Math.PI, l = (round.lean * Math.PI) / 180, u = Math.cos(a) * round.rx, v = Math.sin(a) * round.ry;
    return api.ground((round.x + u * Math.cos(l) - v * Math.sin(l)) * km, (round.y + u * Math.sin(l) + v * Math.cos(l)) * km);
  };
  const go = (group, round, seconds, turn) => {
    const t = seconds / round.seconds;
    group.position.copy(spot(round, t));
    group.rotation.y = facing(group.position, spot(round, t + 0.01)) + turn;
  };

  let began = 0;
  api.each((open, now) => {
    began ||= now;
    const s = (now - began) / 1000, up = Math.min(1, Math.max(0, open * 2.2 - 1.2));
    castle.position.copy(api.ground(CASTLE[0] * km, CASTLE[1] * km));
    castle.scale.setScalar(CASTLE_SIZE * up + 0.001);
    boat.position.copy(api.ground(BOAT[0] * km, BOAT[1] * km));
    boat.rotation.set(Math.sin(s * 1.1) * 0.05, 0.7, Math.sin(s * 0.8) * 0.06);
    boat.scale.setScalar(11 * up + 0.001);
    go(swimmer, ROUNDS.swimmer, s, Math.PI / 2);
    swimmer.rotation.x = Math.sin(s * 5) * 0.3;
    go(cyclist, ROUNDS.cyclist, s, Math.PI / 2);
    go(runner.group, ROUNDS.runner, s, 0);
    runner.pose(s * 1.35, up);
    swimmer.scale.setScalar(ROUNDS.swimmer.scale * up + 0.001);
    cyclist.scale.setScalar(ROUNDS.cyclist.scale * up + 0.001);
    runner.group.scale.setScalar(ROUNDS.runner.scale * up + 0.001);
  });
};
