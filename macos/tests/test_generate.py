import importlib.util
import tempfile
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('generate',ROOT/'generate.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)

class GeneratedArtifacts(unittest.TestCase):
    def test_separation_and_stop_guards(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder);module.generate(path)
            ui=(path/'ui.js').read_text();agent=(path/'portal-agent.js').read_text()
            self.assertNotIn('chrome.runtime.sendMessage',ui)
            self.assertNotIn("$('#close')",ui)
            self.assertIn("if(stop)throw Error('Gestoppt.",ui)
            self.assertIn('if(sameType.length)',agent)
            self.assertIn("if(stop)throw Error('Gestoppt.",agent)
            self.assertEqual(agent.count('const german='),1)
            self.assertIn("connect-src 'none'",(path/'index.html').read_text())
    def test_generation_is_deterministic(self):
        with tempfile.TemporaryDirectory() as first,tempfile.TemporaryDirectory() as second:
            module.generate(Path(first));module.generate(Path(second))
            for name in ['ui.js','portal-agent.js','index.html']:
                self.assertEqual((Path(first)/name).read_bytes(),(Path(second)/name).read_bytes())

if __name__=='__main__':unittest.main()
