#!/usr/bin/env python3
"""Publie les données du site à partir de la source complète (privée).

Source complète (avec tous les secrets MJ) : ../Asterre-prive/data/*.json
  — hors du dépôt, jamais envoyée en clair sur GitHub.

Pour chaque fichier, le script écrit dans data/ <fichier>.json.mj : la copie COMPLÈTE
chiffrée (AES-256-CBC, PBKDF2-SHA256), que le site déchiffre avec la phrase MJ.
Il n'y a plus de version publique : ce que voient les joueurs vient du direct
(js/direct.js), où le MJ choisit lui-même ce qui est révélé.

La phrase de passe est lue dans le Trousseau macOS (service « asterre-mj »),
jamais affichée ni écrite dans un fichier :
    security add-generic-password -a "$USER" -s asterre-mj -w
(la commande demande la phrase deux fois).

Usage :
    python3 outils/publier.py            # rapport seulement
    python3 outils/publier.py --ecrire   # écrit data/*.json.mj
    python3 outils/publier.py --ouvrir   # (re)crée la source privée en déchiffrant data/*.json.mj
"""
import base64, json, os, subprocess, sys

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIVE = os.environ.get("ASTERRE_PRIVE", os.path.join(os.path.dirname(RACINE), "Asterre-prive", "data"))
PUBLIC = os.path.join(RACINE, "data")
FICHIERS = ["iles-saintes.json", "dremora.json", "asterre-monde.json", "alchimie.json"]
ITER = 200000


def phrase():
    if os.environ.get("ASTERRE_PHRASE_TEST"):          # tests uniquement
        return os.environ["ASTERRE_PHRASE_TEST"]
    r = subprocess.run(["security", "find-generic-password", "-s", "asterre-mj", "-w"],
                       capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit("Phrase MJ introuvable dans le Trousseau (service « asterre-mj »). Voir l'aide en tête du script.")
    return r.stdout.rstrip("\n")


def openssl(args, donnees, secret):
    env = dict(os.environ, ASTERRE_K=secret)
    r = subprocess.run(["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-iter", str(ITER), "-md", "sha256",
                        "-pass", "env:ASTERRE_K"] + args, input=donnees, capture_output=True, env=env)
    if r.returncode != 0:
        sys.exit("Échec openssl : " + r.stderr.decode(errors="replace").strip())
    return r.stdout


def chiffrer(texte, secret):
    return base64.b64encode(openssl(["-salt"], texte.encode("utf-8"), secret)).decode("ascii")


def dechiffrer(b64, secret):
    return openssl(["-d"], base64.b64decode(b64), secret).decode("utf-8")


def main():
    if "--ouvrir" in sys.argv:
        s = phrase(); os.makedirs(PRIVE, exist_ok=True)
        for f in FICHIERS:
            c = os.path.join(PUBLIC, f + ".mj")
            if os.path.exists(c):
                open(os.path.join(PRIVE, f), "w", encoding="utf-8").write(dechiffrer(open(c).read(), s))
                print("ouvert :", f)
        return
    if not os.path.isdir(PRIVE):
        sys.exit(f"Source privée absente : {PRIVE}  (utilisez --ouvrir)")
    s = phrase() if "--ecrire" in sys.argv else None
    for f in FICHIERS:
        src = os.path.join(PRIVE, f)
        if not os.path.exists(src):
            print("absent, ignoré :", f); continue
        texte = open(src, encoding="utf-8").read()
        complet = json.loads(texte)
        print(f"{f}: {len(texte)//1024} Ko")
        if s:
            enc = chiffrer(texte, s)
            assert dechiffrer(enc, s) == texte, "vérification du chiffrement échouée"
            open(os.path.join(PUBLIC, f + ".mj"), "w").write(enc)
        if f == "iles-saintes.json":  # données de tests.html : sur cet ordinateur seulement (ignoré par Git)
            open(os.path.join(RACINE, "tests-donnees.json"), "w", encoding="utf-8").write(json.dumps({k: complet[k] for k in ("lieux", "routes", "iles", "transports", "modificateurs", "reglages") if k in complet}, ensure_ascii=False))
    if s:
        print("→ data/ publié (copies chiffrées vérifiées)")


if __name__ == "__main__":
    main()
