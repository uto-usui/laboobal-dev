"""GPU と CPU を順番に使う。使い方は docs/mitaka-platform-plan.md の「GPU と CPU を順番に使うためのルール」。

python3 scripts/mitaka-lab/lock.py gpu [--first | --last] [--limit 秒] -- コマンド
python3 scripts/mitaka-lab/lock.py --status
"""

import argparse
import fcntl
import os
import pathlib
import signal
import subprocess
import sys
import time

# 並んだ時刻をこの分だけずらす（分）。順番を抜いても、抜かれ続ける処理は出ない。
SHIFT = {"first": -60, "normal": 0, "last": 30}


def grab(path):
    fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o644)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return fd
    except BlockingIOError:
        os.close(fd)
        return None


def busy(path):
    fd = grab(path)
    if fd is None:
        return True
    os.close(fd)
    return False


def alive(queue, pattern):
    found = []
    for path in sorted(queue.glob(pattern)):
        try:
            fd = os.open(path, os.O_RDWR)
        except FileNotFoundError:
            continue
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            # 持ち主がいない。強制終了された処理の残り。
            path.unlink(missing_ok=True)
        except BlockingIOError:
            found.append(path)
        finally:
            os.close(fd)
    return found


def needs(path):
    return set(path.name.split("-")[-1].split("+"))


def blocked(root, ahead, wanted):
    for path in ahead:
        shared = needs(path) & wanted
        if not shared:
            continue
        # 両方を待つ処理が CPU の空きを待っている間は、GPU だけの処理を先に通す。
        if shared == {"gpu"} and "cpu" in needs(path) and busy(root / "mitaka-cpu.lock"):
            continue
        return True
    return False


def take(root, wanted):
    held = []
    for name in sorted(wanted):
        fd = grab(root / f"mitaka-{name}.lock")
        if fd is None:
            for other in held:
                os.close(other)
            return None
        held.append(fd)
    return held


def family(pid):
    # Playwright はブラウザを別のプロセスグループで起動するので、親子をたどって集める。
    children = {}
    for line in subprocess.check_output(["ps", "-axo", "pid=,ppid="], text=True).splitlines():
        child, parent = map(int, line.split())
        children.setdefault(parent, []).append(child)
    found = [pid]
    for parent in found:
        found += children.get(parent, [])
    return found


def exists(pid):
    try:
        os.kill(pid, 0)
        return True
    except ProcessLookupError:
        return False


def stop(process):
    members = family(process.pid)
    for sign, seconds in ((signal.SIGTERM, 10), (signal.SIGKILL, 5)):
        for pid in members:
            try:
                os.kill(pid, sign)
            except ProcessLookupError:
                pass
        until = time.time() + seconds
        while time.time() < until:
            process.poll()
            members = [pid for pid in members if exists(pid)]
            if not members:
                return
            time.sleep(0.1)


def run(command, limit, held):
    # ロックを子にも持たせる。lock.py だけが強制終了されても、子が動く間は次に渡らない。
    process = subprocess.Popen(command, start_new_session=True, pass_fds=held)
    try:
        return process.wait(limit)
    except subprocess.TimeoutExpired:
        print(f"{limit} 秒を過ぎたので止めました", file=sys.stderr)
        stop(process)
        return 124
    except BaseException:
        stop(process)
        raise


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("names", nargs="*", choices=["gpu", "cpu"])
    parser.add_argument("--status", action="store_true")
    order = parser.add_mutually_exclusive_group()
    order.add_argument("--first", dest="rank", action="store_const", const="first")
    order.add_argument("--last", dest="rank", action="store_const", const="last")
    parser.add_argument("--limit", type=int, default=600)
    parser.set_defaults(rank="normal")
    own, command = sys.argv[1:], []
    if "--" in own:
        cut = own.index("--")
        own, command = own[:cut], own[cut + 1 :]
    args = parser.parse_args(own)
    root = pathlib.Path(
        subprocess.check_output(
            ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], text=True
        ).strip()
    )
    root = pathlib.Path(os.environ.get("MITAKA_LOCK_DIR", root))
    queue = root / "mitaka-queue"
    queue.mkdir(exist_ok=True)

    if args.status:
        for title, pattern in (("実行中", "run-*"), ("待ち", "[0-9]*")):
            for path in alive(queue, pattern):
                try:
                    print(title, path.name, path.read_text().strip(), sep="\t")
                except FileNotFoundError:
                    continue
        return 0
    if not args.names or not command:
        parser.error("gpu か cpu と、-- のあとにコマンドが要ります")

    wanted = set(args.names)
    began = time.time()
    label = f"{pathlib.Path.cwd().name}\t{' '.join(command)[:160]}"
    tail = f"{time.time_ns() + SHIFT[args.rank] * 60 * 10**9}-{os.getpid()}-{'+'.join(sorted(wanted))}"
    # ロックを取ってから名前を付ける。先に見えると、残りものとして消される。
    ticket = queue / f".{tail}"
    mine = os.open(ticket, os.O_RDWR | os.O_CREAT, 0o644)
    fcntl.flock(mine, fcntl.LOCK_EX)
    os.write(mine, label.encode())
    ticket = ticket.rename(queue / tail)

    def leave(number, _):
        raise SystemExit(128 + number)

    for number in (signal.SIGTERM, signal.SIGINT, signal.SIGHUP):
        signal.signal(number, leave)
    try:
        while True:
            ahead = [p for p in alive(queue, "[0-9]*") if p.name < ticket.name]
            held = None if blocked(root, ahead, wanted) else take(root, wanted)
            if held:
                break
            time.sleep(0.5)
        ticket = ticket.rename(queue / f"run-{tail}")
        started = time.time()
        code = None
        try:
            code = run(command, args.limit, [*held, mine])
        finally:
            # 子が残っていても、ここで次に渡す。
            for fd in held:
                fcntl.flock(fd, fcntl.LOCK_UN)
            with open(queue / "log.tsv", "a") as log:
                log.write(
                    f"{time.strftime('%m-%d %H:%M:%S', time.localtime(started))}\t{'+'.join(sorted(wanted))}\t{args.rank}\t"
                    f"待ち {started - began:.0f}\t実行 {time.time() - started:.0f}\t終了 {code}\t{label}\n"
                )
        return code if code >= 0 else 128 - code
    finally:
        ticket.unlink(missing_ok=True)


sys.exit(main())
