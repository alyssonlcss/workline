# Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
# Software proprietário e confidencial. Uso não autorizado é proibido.

"""
Cria atalhos nativos (.lnk) no Windows (Área de Trabalho e Menu Iniciar)
via API COM nativa (IShellLinkW / IPersistFile), sem invocar powershell.exe
ou scripts externos, evitando alertas em antivírus/EDR corporativos.
"""

import ctypes
from ctypes import wintypes
import os
from pathlib import Path
import uuid


class _GUID(ctypes.Structure):
    _fields_ = [
        ("Data1", ctypes.c_uint32),
        ("Data2", ctypes.c_uint16),
        ("Data3", ctypes.c_uint16),
        ("Data4", ctypes.c_ubyte * 8),
    ]


def _make_guid(guid_str: str) -> _GUID:
    return _GUID.from_buffer_copy(uuid.UUID(guid_str).bytes_le)


_CLSID_SHELL_LINK = _make_guid("{00021401-0000-0000-C000-000000000046}")
_IID_ISHELL_LINK_W = _make_guid("{000214F9-0000-0000-C000-000000000046}")
_IID_IPERSIST_FILE = _make_guid("{0000010B-0000-0000-C000-000000000046}")

_FOLDERID_DESKTOP = _make_guid("{B4BFCC3A-DB2C-424C-B029-7FE99A87C641}")
_FOLDERID_PROGRAMS = _make_guid("{A77F5D77-2E2B-44C3-A6A2-ABA601054A51}")

_CLSCTX_INPROC_SERVER = 1
_MARKER_FILENAME = ".shortcut-created"


def _get_known_folder(folder_id: _GUID) -> Path | None:
    if os.name != "nt":
        return None
    shell32 = ctypes.windll.shell32
    ole32 = ctypes.windll.ole32

    shell32.SHGetKnownFolderPath.argtypes = [
        ctypes.POINTER(_GUID),
        wintypes.DWORD,
        wintypes.HANDLE,
        ctypes.POINTER(ctypes.c_void_p),
    ]
    shell32.SHGetKnownFolderPath.restype = ctypes.c_long
    ole32.CoTaskMemFree.argtypes = [ctypes.c_void_p]
    ole32.CoTaskMemFree.restype = None

    path_ptr = ctypes.c_void_p()
    hr = shell32.SHGetKnownFolderPath(ctypes.byref(folder_id), 0, None, ctypes.byref(path_ptr))
    if hr != 0 or not path_ptr.value:
        return None
    try:
        return Path(ctypes.wstring_at(path_ptr.value))
    finally:
        ole32.CoTaskMemFree(path_ptr.value)


def _vtable_call(iface_ptr: ctypes.c_void_p, index: int, restype, argtypes, *args):
    vtable = ctypes.cast(iface_ptr.value, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
    fn = ctypes.WINFUNCTYPE(restype, ctypes.c_void_p, *argtypes)(vtable[index])
    return fn(iface_ptr, *args)


def create_windows_shortcut(
    lnk_path: Path,
    target_path: Path,
    arguments: str = "",
    working_dir: Path | None = None,
    icon_path: Path | None = None,
    description: str = "",
) -> bool:
    """Cria ou atualiza um arquivo de atalho .lnk usando COM nativo do Windows."""
    if os.name != "nt":
        return False

    ole32 = ctypes.windll.ole32
    ole32.CoInitialize.argtypes = [ctypes.c_void_p]
    ole32.CoInitialize.restype = ctypes.c_long
    ole32.CoUninitialize.argtypes = []
    ole32.CoUninitialize.restype = None
    ole32.CoCreateInstance.argtypes = [
        ctypes.POINTER(_GUID),
        ctypes.c_void_p,
        wintypes.DWORD,
        ctypes.POINTER(_GUID),
        ctypes.POINTER(ctypes.c_void_p),
    ]
    ole32.CoCreateInstance.restype = ctypes.c_long

    hr_init = ole32.CoInitialize(None)
    should_uninit = hr_init in (0, 1)

    shell_link = ctypes.c_void_p()
    persist_file = ctypes.c_void_p()

    try:
        hr = ole32.CoCreateInstance(
            ctypes.byref(_CLSID_SHELL_LINK),
            None,
            _CLSCTX_INPROC_SERVER,
            ctypes.byref(_IID_ISHELL_LINK_W),
            ctypes.byref(shell_link),
        )
        if hr != 0 or not shell_link.value:
            return False

        # IShellLinkW::SetPath (vtable 20)
        if _vtable_call(shell_link, 20, ctypes.c_long, [ctypes.c_wchar_p], str(target_path)) != 0:
            return False

        # IShellLinkW::SetArguments (vtable 11)
        if arguments:
            _vtable_call(shell_link, 11, ctypes.c_long, [ctypes.c_wchar_p], arguments)

        # IShellLinkW::SetWorkingDirectory (vtable 9)
        if working_dir:
            _vtable_call(shell_link, 9, ctypes.c_long, [ctypes.c_wchar_p], str(working_dir))

        # IShellLinkW::SetDescription (vtable 7)
        if description:
            _vtable_call(shell_link, 7, ctypes.c_long, [ctypes.c_wchar_p], description)

        # IShellLinkW::SetIconLocation (vtable 17)
        if icon_path and icon_path.exists():
            _vtable_call(shell_link, 17, ctypes.c_long, [ctypes.c_wchar_p, ctypes.c_int], str(icon_path), 0)

        # IUnknown::QueryInterface (vtable 0) -> IPersistFile
        hr_qi = _vtable_call(
            shell_link,
            0,
            ctypes.c_long,
            [ctypes.POINTER(_GUID), ctypes.POINTER(ctypes.c_void_p)],
            ctypes.byref(_IID_IPERSIST_FILE),
            ctypes.byref(persist_file),
        )
        if hr_qi != 0 or not persist_file.value:
            return False

        lnk_path.parent.mkdir(parents=True, exist_ok=True)
        # IPersistFile::Save (vtable 6)
        hr_save = _vtable_call(
            persist_file,
            6,
            ctypes.c_long,
            [ctypes.c_wchar_p, wintypes.BOOL],
            str(lnk_path),
            True,
        )
        return hr_save == 0
    except Exception:
        return False
    finally:
        if persist_file.value:
            _vtable_call(persist_file, 2, ctypes.c_ulong, [])
        if shell_link.value:
            _vtable_call(shell_link, 2, ctypes.c_ulong, [])
        if should_uninit:
            ole32.CoUninitialize()


def ensure_portable_shortcuts(root_dir: Path, launcher_file: Path, ico_path: Path, data_dir: Path) -> None:
    """
    Garante o atalho do WorkLine na Área de Trabalho e no Menu Iniciar na
    primeira execução do pacote portável (ou quando a pasta muda de local).
    """
    if os.name != "nt":
        return

    pythonw = root_dir / "runtime" / "python" / "pythonw.exe"
    if not pythonw.exists():
        # Modo desenvolvimento (fora do bundle portável): não cria atalho.
        return

    marker_path = data_dir / _MARKER_FILENAME
    current_root = str(root_dir.resolve())
    try:
        if marker_path.exists() and marker_path.read_text(encoding="utf-8").strip() == current_root:
            return
    except Exception:
        pass

    created_any = False
    arguments = f'"{launcher_file.resolve()}"'
    for folder_id in (_FOLDERID_DESKTOP, _FOLDERID_PROGRAMS):
        target_dir = _get_known_folder(folder_id)
        if not target_dir or not target_dir.exists():
            continue
        ok = create_windows_shortcut(
            lnk_path=target_dir / "WorkLine.lnk",
            target_path=pythonw,
            arguments=arguments,
            working_dir=root_dir,
            icon_path=ico_path,
            description="WorkLine Desktop",
        )
        if ok:
            created_any = True

    if created_any:
        try:
            data_dir.mkdir(parents=True, exist_ok=True)
            marker_path.write_text(current_root, encoding="utf-8")
        except Exception:
            pass
