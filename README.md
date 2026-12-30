# Maroo Agent Dashboard

[Open the dashboard](https://vlsss12.github.io/maroo-agent-dashboard/)

An independent, read-only explorer for Maroo Testnet (chain 4100101). Enter a decimal ERC-8004 agent ID and choose Refresh. The URL fragment stores the selected ID, so a link ending in #0 opens agent 0.

## What the numbers mean

- **Wallet** uses getAgentWallet and eth_getBalance. The ERC-721 owner comes from ownerOf and may differ from the wallet.
- **Reputation** reports the number of client addresses returned by getClients. It does not calculate a trust score or filter out revoked feedback.
- **Activity** includes up to 50 transactions returned by Blockscout for the wallet. This can include unrelated transfers. Explorer indexing can lag the RPC snapshot.
- **Contracts & PCL** inspects up to eight addresses discovered from successful deployments and set(uint256) calls in that history. It reads get() where available. For a single ALLOW_LIST_POLICY it resolves the list ID, selector and wallet membership. Membership alone cannot predict whether a transaction succeeds.
- **Privacy & EAS** reads the public pool tree and discovers the schema registry, attestation service and indexer. No private notes or personal identity data are requested.

## Run locally

From the repository root, run `python3 -m http.server 8743 --bind 127.0.0.1 --directory docs` and open http://127.0.0.1:8743/. There are no build steps, wallet extensions or API keys. GitHub Pages serves the docs directory on main.

The browser queries the [Maroo RPC](https://rpc-testnet.maroo.io) and [Blockscout](https://explorer-testnet.maroo.io) directly. These services see the lookup requests. Inline Base64 JSON is rendered as text. The app does not fetch remote registration documents or sign transactions.

## References

[Maroo developer portal](https://docs.maroo.io/) · [Maroo precompile interfaces](https://github.com/Hashed-Open-Finance/maroo-assets) · [ERC-8004](https://eips.ethereum.org/EIPS/eip-8004)
