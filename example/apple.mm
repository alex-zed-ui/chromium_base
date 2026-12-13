#import <Foundation/Foundation.h>

#include "base/at_exit.h"
#include "base/files/file_util.h"
#include "base/files/scoped_temp_dir.h"
#include "base/functional/bind.h"
#include "base/strings/sys_string_conversions.h"
#include "base/synchronization/waitable_event.h"
#include "base/task/thread_pool.h"
#include "base/task/thread_pool/thread_pool_instance.h"

bool CheckAppleSDK() {
  @autoreleasepool {
    NSString* value = base::SysUTF8ToNSString("Chromium base");
    if (base::SysNSStringToUTF8(value) != "Chromium base") {
      return false;
    }
  }

  base::AtExitManager at_exit;
  base::ScopedTempDir temp;
  if (!temp.CreateUniqueTempDir()) {
    return false;
  }
  auto path = temp.GetPath().AppendASCII("sample.txt");
  if (!base::WriteFile(path, "42")) {
    return false;
  }
  base::ThreadPoolInstance::CreateAndStartWithDefaultParams("BaseExample");
  base::WaitableEvent done;
  std::string result;
  const bool posted = base::ThreadPool::PostTask(
      FROM_HERE, {base::MayBlock()},
      base::BindOnce(
          [](base::FilePath file, std::string& text, base::WaitableEvent& event) {
            if (!base::ReadFileToString(file, &text)) {
              text.clear();
            }
            event.Signal();
          },
          path, std::ref(result), std::ref(done)));
  const bool completed = posted && done.TimedWait(base::Seconds(10));
  base::ThreadPoolInstance::Get()->Shutdown();
  return completed && result == "42";
}
