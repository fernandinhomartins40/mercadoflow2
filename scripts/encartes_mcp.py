"""Run MercadoFlow MCP tools over stdio using the private Codex configuration.

Credentials stay in the user configuration and are never written to batch reports.
Requests are explicit JSON objects {name, arguments}; this client does not publish.
"""

import argparse
import json
import os
from pathlib import Path
import queue
import subprocess
import threading
import time
import tomllib


def pace_tools(name):
    """Coordinate all batch clients sharing the same API key (120 HTTP calls/min).

    One MCP tool can make several HTTP calls. Reserve weighted slots at 80/min
    so uploads, previews and incidental requests stay below the server limit.
    The lock/state hold timing only; no credential or request body is stored.
    """
    costs = {'guia_de_criacao': 0, 'montar_formato': 6, 'baixar_previa': 2,
             'atualizar_tema': 2, 'ajustar_elemento': 2, 'remover_elemento': 2,
             'definir_areas': 2}
    cost = costs.get(name, 1)
    if not cost:
        return
    root = Path(__file__).resolve().parents[1] / 'data/encartes/mcp-validacao'
    root.mkdir(parents=True, exist_ok=True)
    lock_path, state_path = root / 'batch-rate.lock', root / 'batch-rate.json'
    with lock_path.open('a+b') as lock:
        lock.seek(0, os.SEEK_END)
        if not lock.tell():
            lock.write(b'0')
            lock.flush()
        lock.seek(0)
        if os.name == 'nt':
            import msvcrt
            while True:
                try:
                    msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                    break
                except OSError:
                    time.sleep(0.05)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            state = json.loads(state_path.read_text(encoding='utf-8')) if state_path.exists() else {}
            start = max(time.time(), state.get('next_at', 0))
            state_path.write_text(json.dumps({'next_at': start + cost * 0.75}), encoding='utf-8')
        finally:
            lock.seek(0)
            if os.name == 'nt':
                msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(lock, fcntl.LOCK_UN)
    delay = start - time.time()
    if delay > 0:
        time.sleep(delay)


class MercadoFlowMCP:
    def __init__(self, timeout=120):
        config = tomllib.loads((Path.home() / '.codex/config.toml').read_text(encoding='utf-8-sig'))
        server = config['mcp_servers']['mercadoflow-temas']
        if server.get('enabled') is False:
            raise RuntimeError('O MCP mercadoflow-temas esta desabilitado.')
        env = os.environ.copy()
        env.update(server.get('env', {}))
        self.process = subprocess.Popen(
            [server['command'], *server.get('args', [])], env=env,
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding='utf-8', cwd=server.get('cwd'),
        )
        self.messages = queue.Queue()
        self.sequence = 0
        self.timeout = timeout
        threading.Thread(target=self._read, daemon=True).start()
        self.info = self.rpc('initialize', {
            'protocolVersion': '2025-06-18', 'capabilities': {},
            'clientInfo': {'name': 'mercadoflow-batch-client', 'version': '1.0'},
        })
        self.process.stdin.write(json.dumps({'jsonrpc': '2.0', 'method': 'notifications/initialized'}) + '\n')
        self.process.stdin.flush()
        self.tools = {t['name']: t for t in self.rpc('tools/list', {})['tools']}

    def _read(self):
        for line in self.process.stdout:
            self.messages.put(line)
        self.messages.put(None)

    def rpc(self, method, params):
        self.sequence += 1
        self.process.stdin.write(json.dumps({
            'jsonrpc': '2.0', 'id': self.sequence, 'method': method, 'params': params,
        }) + '\n')
        self.process.stdin.flush()
        while True:
            line = self.messages.get(timeout=self.timeout)
            if line is None:
                raise RuntimeError('O processo MCP encerrou sem resposta.')
            message = json.loads(line)
            if message.get('id') == self.sequence:
                break
        if 'error' in message:
            raise RuntimeError('Erro JSON-RPC: ' + str(message['error'].get('message')))
        return message['result']

    def call(self, name, arguments=None):
        if name not in self.tools:
            raise ValueError('Ferramenta nao anunciada pelo servidor: ' + name)
        pace_tools(name)
        result = self.rpc('tools/call', {'name': name, 'arguments': arguments or {}})
        text = '\n'.join(c['text'] for c in result.get('content', []) if c.get('type') == 'text')
        if result.get('isError'):
            raise RuntimeError(name + ': ' + text)
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            return text

    def close(self):
        self.process.terminate()
        try:
            self.process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--requests', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    requests = json.loads(args.requests.read_text(encoding='utf-8-sig'))
    if not isinstance(requests, list):
        requests = [requests]
    results = []
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with MercadoFlowMCP() as client:
        for request in requests:
            result = client.call(request['name'], request.get('arguments', {}))
            results.append({'request': request, 'result': result})
            args.output.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf-8')
            print(request['name'] + ': OK', flush=True)
    print(str(args.output.resolve()))


if __name__ == '__main__':
    main()
