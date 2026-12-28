#import <Foundation/Foundation.h>
static NSString *decode(NSData *data) {
    if (!data || data.length == 0 || data.length > 1024*1024) return nil;
    @try {
        id object = nil;
        const unsigned char *b = data.bytes;
        if (data.length >= 8 && memcmp(b,"bplist00",8)==0) {
            NSError *error = nil;
            NSSet *classes = [NSSet setWithArray:@[[NSAttributedString class],[NSMutableAttributedString class],[NSString class],[NSMutableString class],[NSDictionary class],[NSMutableDictionary class],[NSArray class],[NSMutableArray class],[NSNumber class],[NSData class],[NSNull class]]];
            object = [NSKeyedUnarchiver unarchivedObjectOfClasses:classes fromData:data error:&error];
        } else {
            // Only decode Apple typedstream archives from the user's own outgoing records.
            const unsigned char pattern[] = "streamtyped";
            if (data.length < 15 || memcmp(b+2,pattern,sizeof(pattern)-1)!=0) return nil;
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
            object = [NSUnarchiver unarchiveObjectWithData:data];
#pragma clang diagnostic pop
        }
        if (![object isKindOfClass:[NSAttributedString class]]) return nil;
        return [(NSAttributedString *)object string];
    } @catch (NSException *exception) { return nil; }
}
int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc==2 && strcmp(argv[1],"--test")==0) {
            NSString *text=@"Fictional line\nsecond line 🙂";
            NSAttributedString *sample=[[NSAttributedString alloc] initWithString:text];
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
            NSData *old=[NSArchiver archivedDataWithRootObject:sample];
#pragma clang diagnostic pop
            NSData *keyed=[NSKeyedArchiver archivedDataWithRootObject:sample requiringSecureCoding:YES error:nil];
            if (![decode(old) isEqualToString:text] || ![decode(keyed) isEqualToString:text]) {fprintf(stderr,"Synthetic round trip failed\n");return 1;}
            puts("Synthetic typedstream and keyed archive round trips passed.");return 0;
        }
        NSData *data=[[NSFileHandle fileHandleWithStandardInput] readDataToEndOfFile];
        NSString *result=decode(data);
        if(!result) {fprintf(stderr,"Unsupported attributed body\n");return 2;}
        NSData *utf8=[result dataUsingEncoding:NSUTF8StringEncoding];
        if(!utf8)return 2;
        [[NSFileHandle fileHandleWithStandardOutput] writeData:utf8];
        return 0;
    }
}
