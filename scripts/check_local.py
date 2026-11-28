"""Read-only HTTP checks for the localhost development server, not browser automation."""
import json
from urllib.error import HTTPError
from urllib.request import urlopen


def main():
    for path,expected in [('/',200),('/research/ec.json',200),('/data/research/ec.full.json',403),('/data/external/museos_ecuador_2019.xlsx',403)]:
        payload=None
        try:
            with urlopen('http://127.0.0.1:5173'+path,timeout=8) as response:
                status=response.status
                if path=='/research/ec.json':payload=json.load(response)
        except HTTPError as error:status=error.code
        print(path,status)
        assert status==expected,(path,status,expected)
        if payload:
            assert len(payload['records'])==510
            assert all('original' not in r for r in payload['records'])
            print('Projection: 510 source records; original contact columns excluded')


if __name__=='__main__':main()
