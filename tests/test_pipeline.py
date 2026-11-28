"""Offline critical tests. All synthetic entities remain in this test module."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from pipeline.normalize import normalize_entity, geojson, values
from pipeline import extract


def claim(value=None, rank="normal", snaktype="value"):
    return {"rank":rank,"mainsnak":{"snaktype":snaktype,"datavalue":{"value":value}}}


class NormalizationTests(unittest.TestCase):
    def test_missing_values_not_invented_and_languages_separate(self):
        r=normalize_entity({"id":"Q999999999","labels":{"en":{"value":"DEMONSTRATION"}}},{},set(),"Q736")
        self.assertIsNone(r["labels"]["es"])
        self.assertEqual(r["coordinates"],[])
        self.assertEqual(r["claim_states"]["P17"],["no_statement"])
        self.assertEqual(r["review_status"],"unreviewed")

    def test_best_rank_and_multiple_types(self):
        e={"id":"Q999999999","claims":{"P31":[claim({"id":"Q33506"}),claim({"id":"Q588140"})]}}
        self.assertEqual(len(normalize_entity(e,{},set(),"Q736")["types"]),2)
        e["claims"]["P31"].append(claim({"id":"Q148319"},"preferred"))
        self.assertEqual(values(e,"P31"),[{"id":"Q148319"}])

    def test_explicit_unknown_and_novalue_remain_distinct(self):
        e={"id":"Q999999999","claims":{"P17":[claim(snaktype="somevalue")],"P625":[claim(snaktype="novalue")]}}
        r=normalize_entity(e,{},set(),"Q736")
        self.assertEqual(r["claim_states"]["P17"],["somevalue"])
        self.assertEqual(r["claim_states"]["P625"],["novalue"])
        self.assertEqual(r["countries"],[])

    def test_geojson_order_multiple_locations_and_invalid_globe(self):
        earth="http://www.wikidata.org/entity/Q2"
        e={"id":"Q999999999","claims":{"P625":[claim({"latitude":-1,"longitude":-78,"globe":earth,"precision":.01}),claim({"latitude":-2,"longitude":-79,"globe":earth}),claim({"latitude":999,"longitude":0,"globe":earth}),claim({"latitude":0,"longitude":0,"globe":"moon"})]}}
        r=normalize_entity(e,{},set(),"Q736")
        features=geojson([r])["features"]
        self.assertEqual(len(features),2)
        self.assertEqual(features[0]["geometry"]["coordinates"],[-78,-1])

    def test_failed_query_never_replaces_valid_snapshot(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            catalog=root/"public/data/ec.json"
            catalog.parent.mkdir(parents=True)
            catalog.write_text('{"test":"retained snapshot"}',encoding="utf-8")
            before=catalog.read_bytes()
            with patch.object(extract,"ROOT",root), patch.object(extract.Client,"query",side_effect=TimeoutError("TEST ONLY")):
                self.assertFalse(extract.extract({"code":"ec","qid":"Q736"},refresh=True))
            self.assertEqual(catalog.read_bytes(),before)
            self.assertEqual(json.loads((root/"public/data/ec.status.json").read_text())["status"],"error")


class RealSnapshotTests(unittest.TestCase):
    def test_saved_responses_match_manifests_and_normalized_counts(self):
        for code in ("ec","ve","pe"):
            d=json.loads((extract.ROOT/f"public/data/{code}.json").read_text(encoding="utf-8"))
            manifest_path=extract.ROOT/d["manifest_path"]
            manifest=json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(manifest["status"],"success")
            for request in manifest["requests"]:
                raw=(manifest_path.parent/f"{request['name']}.json").read_bytes()
                self.assertEqual(hashlib.sha256(raw).hexdigest(),request["sha256"])
            rows=json.loads((manifest_path.parent/"scientific-table.json").read_text(encoding="utf-8"))["results"]["bindings"]
            self.assertEqual(len({r['item']['value'] for r in rows}),d['counts']['scientific'])
            actual={}
            for row in rows:
                actual.setdefault(row['type']['value'].rsplit('/',1)[-1],set()).add(row['item']['value'])
            self.assertEqual({k:len(v) for k,v in actual.items()},{r['qid']:r['count'] for r in d['type_counts']})
            self.assertEqual(len({r["qid"] for r in d["records"]}),d["counts"]["total"])
            gj=json.loads((extract.ROOT/f"public/data/{code}.geojson").read_text(encoding="utf-8"))
            self.assertEqual(gj,geojson(d["records"]))


if __name__ == "__main__":
    unittest.main()
