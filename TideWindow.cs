using System;
using System.Runtime.InteropServices;
using System.Text;
public class TideWindow {
[DllImport("user32.dll")] static extern bool EnumWindows(Callback cb, IntPtr l);
delegate bool Callback(IntPtr h,IntPtr p);
[DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
[DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h,StringBuilder b,int n);

 [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int n);
 [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h,int n,int value);
 [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int height,int flags);
 [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
 [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr h);
 public static bool Move(uint id){
 bool ok=false;var old=SetThreadDpiAwarenessContext(new IntPtr(-4));
 try{EnumWindows(delegate(IntPtr h,IntPtr ignored){
 uint pid;GetWindowThreadProcessId(h,out pid);if(pid!=id)return true;
 var name=new StringBuilder(128);GetWindowText(h,name,128);if(name.ToString()!="TideWE-9336")return true;
 SetWindowLong(h,-20,(GetWindowLong(h,-20)&~0x40000)|0x08000080);
 SetWindowLong(h,-16,GetWindowLong(h,-16)&~0x00CF0000);
 ok=SetWindowPos(h,new IntPtr(1),GetSystemMetrics(76)-1500,0,1280,720,0x30);
 return false;},IntPtr.Zero);}finally{SetThreadDpiAwarenessContext(old);}
 return ok;
 }
}
