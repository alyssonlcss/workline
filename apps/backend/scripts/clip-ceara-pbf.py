# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.

"""
Recorta nordeste-latest.osm.pbf mantendo APENAS vias roteáveis dentro do Ceará
(bbox -41.55, -7.95, -37.20, -2.70), reduzindo os tiles Valhalla de ~854 MB para ~100 MB.

Uso:
  python clip-ceara-pbf.py <entrada.osm.pbf> <saida-ceara.osm.pbf>
"""

import sys
import osmium

# Bounding box generoso do Ceará (com margem nas divisas)
MIN_LON = -41.55
MAX_LON = -37.20
MIN_LAT = -7.95
MAX_LAT = -2.70

EXCLUDED_HIGHWAYS = {
    "footway", "path", "steps", "cycleway", "pedestrian",
    "bridleway", "corridor", "proposed", "construction",
}


class CollectCearaNodes(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.nodes_in_bbox = set()

    def node(self, n):
        loc = n.location
        if loc.valid() and MIN_LON <= loc.lon <= MAX_LON and MIN_LAT <= loc.lat <= MAX_LAT:
            self.nodes_in_bbox.add(n.id)


class CollectRoutableWays(osmium.SimpleHandler):
    def __init__(self, nodes_in_bbox: set):
        super().__init__()
        self.nodes_in_bbox = nodes_in_bbox
        self.keep_ways = set()
        self.keep_nodes = set()

    def way(self, w):
        hw = w.tags.get("highway")
        if not hw or hw in EXCLUDED_HIGHWAYS:
            return
        # Mantém a via se pelo menos um nó cair dentro do Ceará
        in_ceara = False
        for nd in w.nodes:
            if nd.ref in self.nodes_in_bbox:
                in_ceara = True
                break
        if in_ceara:
            self.keep_ways.add(w.id)
            for nd in w.nodes:
                self.keep_nodes.add(nd.ref)


class WriteFiltered(osmium.SimpleHandler):
    def __init__(self, writer, keep_nodes: set, keep_ways: set):
        super().__init__()
        self.writer = writer
        self.keep_nodes = keep_nodes
        self.keep_ways = keep_ways

    def node(self, n):
        if n.id in self.keep_nodes:
            self.writer.add_node(n)

    def way(self, w):
        if w.id in self.keep_ways:
            self.writer.add_way(w)

    def relation(self, r):
        if r.tags.get("type") != "restriction":
            return
        for m in r.members:
            if m.type == "w" and m.ref in self.keep_ways:
                self.writer.add_relation(r)
                return


def main():
    if len(sys.argv) != 3:
        print("Uso: python clip-ceara-pbf.py <entrada.osm.pbf> <saida-ceara.osm.pbf>")
        sys.exit(1)

    in_path, out_path = sys.argv[1], sys.argv[2]
    print("[ClipCeara] Passo 1/3: identificando nós no Ceará...", flush=True)
    c_nodes = CollectCearaNodes()
    c_nodes.apply_file(in_path)
    print(f"[ClipCeara] {len(c_nodes.nodes_in_bbox)} nós dentro do Ceará.", flush=True)

    print("[ClipCeara] Passo 2/3: selecionando vias roteáveis de carro no Ceará...", flush=True)
    c_ways = CollectRoutableWays(c_nodes.nodes_in_bbox)
    c_ways.apply_file(in_path)
    del c_nodes
    print(f"[ClipCeara] {len(c_ways.keep_ways)} vias e {len(c_ways.keep_nodes)} nós selecionados.", flush=True)

    print(f"[ClipCeara] Passo 3/3: gravando {out_path}...", flush=True)
    writer = osmium.SimpleWriter(out_path)
    try:
        wf = WriteFiltered(writer, c_ways.keep_nodes, c_ways.keep_ways)
        wf.apply_file(in_path)
    finally:
        writer.close()
    print("[ClipCeara] Recorte do Ceará concluído com sucesso!", flush=True)


if __name__ == "__main__":
    main()
