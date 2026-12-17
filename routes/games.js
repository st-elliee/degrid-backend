export default [
  ['get', '/games', 'listGames'],
  ['post', '/games', 'createGame'],
  ['get', '/games/{gameId}', 'getGame'],
  ['put', '/games/{gameId}', 'updateGame'],
  ['delete', '/games/{gameId}', 'deleteGame'],
];
