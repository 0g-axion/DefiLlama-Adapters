const { getLogs2 } = require('../helper/cache/getLogs');

// https://chainscan.0g.ai/address/0xaabd31f24914b48daea998e69683225e289d08b0
const manager = '0xaabd31f24914b48daea998e69683225e289d08b0';
// https://chainscan.0g.ai/address/0x5809c1ff809cfc6fca8518016cdffa8339ba2a3a
const vault = '0x5809c1ff809cfc6fca8518016cdffa8339ba2a3a';
// https://chainscan.0g.ai/address/0x809acd73ac30b4e2d2dfd7d35b1fda850dcd4334
const launchHook = '0x809acd73ac30b4e2d2dfd7d35b1fda850dcd4334';
const fromBlock = 45552804;

async function tvl(api) {
  const pools = await getLogs2({
    api,
    target: manager,
    fromBlock,
    eventAbi: 'event Initialize(bytes32 indexed id, address indexed currency0, address indexed currency1, address hooks, uint24 fee, bytes32 parameters, uint160 sqrtPriceX96, int24 tick)',
  });
  // A launch pool is quoted in native 0G (currency0) and starts with the launched token's whole supply as locked,
  // one-sided liquidity. That token is not counted; the 0G buyers paid in is.
  const launchTokens = new Set(pools.filter(({ hooks }) => hooks.toLowerCase() === launchHook).map(({ currency1 }) => currency1.toLowerCase()));
  const tokens = [...new Set(pools.flatMap(({ currency0, currency1 }) => [currency0.toLowerCase(), currency1.toLowerCase()]))]
    .filter(token => !launchTokens.has(token));

  const reserves = await api.multiCall({
    target: vault,
    abi: 'function reservesOfApp(address,address) view returns (uint256)',
    calls: tokens.map(token => ({ params: [manager, token] })),
  });
  const protocolFees = await api.multiCall({
    target: manager,
    abi: 'function protocolFeesAccrued(address) view returns (uint256)',
    calls: tokens.map(token => ({ params: [token] })),
  });
  tokens.forEach((token, i) => api.add(token, BigInt(reserves[i]) - BigInt(protocolFees[i])));
}

module.exports = {
  start: '2026-09-28',
  methodology: 'Reserves the Comfy pool manager holds in its Vault across all pools, including uncollected liquidity-provider fees and excluding accrued protocol fees. Tokens launched on Comfy are not counted: a launch pool starts with the whole token supply as locked one-sided liquidity, so only the 0G buyers paid in is counted.',
  '0g': { tvl },
};
